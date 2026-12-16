import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserRole, UserStatus } from '../../../prisma/generated/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { IpBlockService } from '../../common/ip-blocks/ip-block.service';
import { normalizeIpAddress } from '../../common/ip-blocks/ip.util';
import { Namespace, Socket } from 'socket.io';
import { randomUUID } from 'crypto';
import { CosmeticChatService } from '../../modules/product-ai/cosmetic-chat.service';
import { CosmeticChatDto } from '../../modules/product-ai/dto/product-ai.dto';
import { BadRequestException, HttpException } from '@nestjs/common';

const ADMIN_LOCATION_ROOM = 'admin:live-locations';
const LOCATION_TTL_SECONDS = 60;
const MIN_LOCATION_UPDATE_INTERVAL_MS = 1000;

interface SocketUser {
  id: string;
  role: UserRole;
}

interface AccessTokenPayload {
  sub: string;
  iat: number;
  exp: number;
}

interface LocationPayload {
  latitude: number;
  longitude: number;
  accuracy?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAllowedOrigin(origin?: string): boolean {
  if (!origin) return true; // Native mobile clients usually do not send Origin.
  const configured = [
    ...(process.env.CORS_ORIGINS ?? '').split(','),
    process.env.FRONTEND_URL ?? 'http://localhost:3001',
    process.env.API_ORIGIN ?? `http://localhost:${process.env.PORT ?? '3000'}`,
  ].map((value) => value.trim()).filter(Boolean);
  return configured.includes(origin);
}

@WebSocketGateway({
  namespace: '/realtime',
  cors: {
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allowed?: boolean) => void,
    ) => callback(null, isAllowedOrigin(origin)),
    credentials: true,
  },
})
export class RealtimeGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  private namespace: Namespace;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly ipBlockService: IpBlockService,
    private readonly cosmeticChat: CosmeticChatService,
  ) {}

  afterInit(namespace: Namespace): void {
    this.namespace = namespace;
    namespace.use((client, next) => {
      void this.authenticate(client).then(() => next()).catch(() => {
        next(new Error('Unauthorized socket connection'));
      });
    });
  }

  handleConnection(client: Socket): void {
    const user = client.data.user as SocketUser;
    void client.join(`user:${user.id}`);
    client.emit('realtime:ready', { userId: user.id });

    const expiresAt = client.data.tokenExpiresAt as number | undefined;
    if (expiresAt) {
      client.data.expirationTimer = setTimeout(
        () => client.disconnect(true),
        Math.max(0, expiresAt - Date.now()),
      );
    }
  }

  async handleDisconnect(client: Socket): Promise<void> {
    const timer = client.data.expirationTimer as NodeJS.Timeout | undefined;
    if (timer) clearTimeout(timer);
    await this.stopSharing(client, false);
  }

  @SubscribeMessage('notification:subscribe')
  subscribeToOwnNotifications(@ConnectedSocket() client: Socket): void {
    // Authenticated sockets are already isolated in their own user room.
    client.emit('notification:subscribed');
  }

  @SubscribeMessage('cosmetics:chat:send')
  async sendCosmeticsChatMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: unknown,
  ): Promise<void> {
    const user = client.data.user as SocketUser;
    const requestId = isRecord(payload) && typeof payload.requestId === 'string'
      ? payload.requestId.slice(0, 80)
      : randomUUID();
    try {
      if (!isRecord(payload)) throw new BadRequestException('Invalid chat request');
      const rateKey = `cosmetic_chat_rate:${user.id}:${Math.floor(Date.now() / 60_000)}`;
      const count = await this.redis.incr(rateKey);
      if (count === 1) await this.redis.expire(rateKey, 70);
      if (count > 10) throw new HttpException('Chat rate limit reached. Please wait a minute and try again.', 429);
      if (typeof payload.message === 'string' && payload.message.length > 2000) {
        throw new BadRequestException('Message must be 2,000 characters or fewer.');
      }
      if (payload.age !== undefined && (!Number.isInteger(payload.age) || Number(payload.age) < 13 || Number(payload.age) > 120)) {
        throw new BadRequestException('Age must be between 13 and 120.');
      }
      if (payload.skinType !== undefined && (typeof payload.skinType !== 'string' || payload.skinType.length > 80)) {
        throw new BadRequestException('Skin type must be 80 characters or fewer.');
      }

      const dto: CosmeticChatDto = {
        message: typeof payload.message === 'string' ? payload.message : undefined,
        sessionId: typeof payload.sessionId === 'string' ? payload.sessionId : undefined,
        age: typeof payload.age === 'number' ? payload.age : undefined,
        skinType: typeof payload.skinType === 'string' ? payload.skinType : undefined,
        photoConsent: payload.photoConsent === true,
      };
      let photo: Express.Multer.File | undefined;
      if (payload.photo !== undefined) {
        if (!(payload.photo instanceof Uint8Array) || typeof payload.photoMimeType !== 'string') {
          throw new BadRequestException('Photo payload is invalid. Choose the image again.');
        }
        if (payload.photo.byteLength > 5 * 1024 * 1024) throw new BadRequestException('Photo must be 5 MB or smaller.');
        photo = {
          buffer: Buffer.from(payload.photo),
          size: payload.photo.byteLength,
          mimetype: payload.photoMimeType,
          fieldname: 'photo',
          originalname: 'cosmetics-photo',
          encoding: 'binary',
          destination: '',
          filename: '',
          path: '',
          stream: null as never,
        };
      }
      const emitProgress = (progress: { stage: string; message: string; progress: number }) => {
        client.emit('cosmetics:chat:progress', { requestId, ...progress });
      };
      emitProgress({ stage: 'started', message: photo ? 'Uploading your request securely…' : 'Request received…', progress: 8 });
      const result = await this.cosmeticChat.chat(user.id, dto, photo, emitProgress);
      emitProgress({ stage: 'complete', message: 'Reply ready.', progress: 100 });
      client.emit('cosmetics:chat:result', { requestId, result });
    } catch (error) {
      const status = error instanceof HttpException ? error.getStatus() : 500;
      const message = error instanceof HttpException
        ? this.httpMessage(error)
        : 'Could not process the chat message. Please try again.';
      client.emit('cosmetics:chat:error', {
        requestId,
        status,
        message: message.slice(0, 500),
      });
    }
  }

  @SubscribeMessage('cosmetics:chat:transcribe')
  async transcribeCosmeticsChatAudio(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: unknown,
  ): Promise<void> {
    const requestId = isRecord(payload) && typeof payload.requestId === 'string'
      ? payload.requestId.slice(0, 80)
      : randomUUID();
    try {
      if (!isRecord(payload)) throw new BadRequestException('Invalid voice request. Please record again.');
      const rateKey = `cosmetic_voice_rate:${(client.data.user as SocketUser).id}:${Math.floor(Date.now() / 60_000)}`;
      const count = await this.redis.incr(rateKey);
      if (count === 1) await this.redis.expire(rateKey, 70);
      if (count > 10) throw new HttpException('Voice transcription limit reached. Please wait a minute and try again.', 429);

      const audioBytes = payload.audio instanceof Uint8Array
        ? Buffer.from(payload.audio)
        : payload.audio instanceof ArrayBuffer
          ? Buffer.from(payload.audio)
          : null;
      const mimeType = typeof payload.audioMimeType === 'string'
        ? payload.audioMimeType.split(';')[0].trim().toLowerCase()
        : '';
      if (!audioBytes?.length || audioBytes.length > 800 * 1024) {
        throw new BadRequestException('Voice recording is empty or too large. Record a shorter clip and try again.');
      }
      if (!['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/mpeg'].includes(mimeType)) {
        throw new BadRequestException('This browser audio format is not supported. Try another browser or type your message.');
      }

      client.emit('cosmetics:chat:transcription:progress', { requestId, message: 'Transcribing your speech…' });
      const transcript = await this.cosmeticChat.transcribeSpeech(audioBytes, mimeType);
      client.emit('cosmetics:chat:transcription:result', { requestId, transcript });
    } catch (error) {
      const message = error instanceof HttpException
        ? this.httpMessage(error)
        : 'Could not transcribe the recording. Please try again or type your message.';
      client.emit('cosmetics:chat:transcription:error', { requestId, message: message.slice(0, 500) });
    }
  }

  @SubscribeMessage('cosmetics:chat:greeting')
  async getCosmeticsChatGreeting(@ConnectedSocket() client: Socket): Promise<void> {
    client.emit('cosmetics:chat:greeting:result', await this.cosmeticChat.greeting());
  }

  @SubscribeMessage('cosmetics:chat:sessions:list')
  async listCosmeticsChatSessions(@ConnectedSocket() client: Socket): Promise<void> {
    const user = client.data.user as SocketUser;
    try {
      client.emit('cosmetics:chat:sessions:result', await this.cosmeticChat.listSessions(user.id));
    } catch {
      client.emit('cosmetics:chat:error', { requestId: 'sessions:list', status: 500, message: 'Could not load your conversations.' });
    }
  }

  @SubscribeMessage('cosmetics:chat:sessions:get')
  async getCosmeticsChatSession(@ConnectedSocket() client: Socket, @MessageBody() payload: unknown): Promise<void> {
    const user = client.data.user as SocketUser;
    const sessionId = isRecord(payload) && typeof payload.sessionId === 'string' ? payload.sessionId : '';
    try {
      client.emit('cosmetics:chat:sessions:one', await this.cosmeticChat.getSession(user.id, sessionId));
    } catch (error) {
      client.emit('cosmetics:chat:error', { requestId: 'sessions:get', status: error instanceof HttpException ? error.getStatus() : 400, message: error instanceof HttpException ? this.httpMessage(error) : 'Could not load that conversation.' });
    }
  }

  @SubscribeMessage('cosmetics:chat:sessions:delete')
  async deleteCosmeticsChatSession(@ConnectedSocket() client: Socket, @MessageBody() payload: unknown): Promise<void> {
    const user = client.data.user as SocketUser;
    const sessionId = isRecord(payload) && typeof payload.sessionId === 'string' ? payload.sessionId : '';
    try {
      const result = await this.cosmeticChat.deleteSession(user.id, sessionId);
      client.emit('cosmetics:chat:sessions:deleted', { sessionId, result });
    } catch (error) {
      client.emit('cosmetics:chat:error', { requestId: 'sessions:delete', status: error instanceof HttpException ? error.getStatus() : 400, message: error instanceof HttpException ? this.httpMessage(error) : 'Could not delete that conversation.' });
    }
  }

  @SubscribeMessage('admin:location:subscribe')
  async subscribeAdminToLocations(@ConnectedSocket() client: Socket): Promise<void> {
    const user = client.data.user as SocketUser;
    if (user.role !== UserRole.ADMIN) {
      client.emit('realtime:error', { code: 'ADMIN_ONLY' });
      return;
    }
    await client.join(ADMIN_LOCATION_ROOM);
    client.emit('admin:location:subscribed');
    const shares = await this.redis.smembers('active_location_shares');
    for (const shareId of shares) {
      const rawLocation = await this.redis.get(this.locationKey(shareId));
      if (rawLocation) {
        client.emit('location:update', JSON.parse(rawLocation) as Record<string, unknown>);
      } else if (!(await this.redis.get(this.shareKey(shareId)))) {
        await this.redis.srem('active_location_shares', shareId);
      }
    }
  }

  @SubscribeMessage('location:share:start')
  async startLocationSharing(@ConnectedSocket() client: Socket): Promise<void> {
    const user = client.data.user as SocketUser;
    if (user.role === UserRole.ADMIN) {
      client.emit('location:error', { code: 'ADMIN_CANNOT_SHARE_CUSTOMER_LOCATION' });
      return;
    }
    if (client.data.locationSharing) {
      client.emit('location:sharing:started', { shareId: client.data.locationShareId });
      return;
    }

    const shareId = randomUUID();
    client.data.locationSharing = true;
    client.data.locationShareId = shareId;
    client.data.lastLocationAt = 0;
    await this.redis.set(
      this.shareKey(shareId),
      JSON.stringify({ userId: user.id, shareId, startedAt: new Date().toISOString() }),
      LOCATION_TTL_SECONDS,
    );
    await this.redis.sadd('active_location_shares', shareId);
    client.emit('location:sharing:started', { shareId });
  }

  @SubscribeMessage('location:update')
  async updateLocation(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: unknown,
  ): Promise<void> {
    const user = client.data.user as SocketUser;
    const sharing = client.data.locationSharing === true;
    const now = Date.now();
    if (!sharing || typeof client.data.locationShareId !== 'string') {
      client.emit('location:error', { code: 'LOCATION_SHARING_NOT_STARTED' });
      return;
    }
    if (now - Number(client.data.lastLocationAt ?? 0) < MIN_LOCATION_UPDATE_INTERVAL_MS) {
      client.emit('location:error', { code: 'LOCATION_UPDATE_TOO_FREQUENT' });
      return;
    }
    const rateKey = `location_update_rate:${user.id}:${Math.floor(now / 1000)}`;
    const userUpdatesThisSecond = await this.redis.incr(rateKey);
    if (userUpdatesThisSecond === 1) await this.redis.expire(rateKey, 2);
    if (userUpdatesThisSecond > 1) {
      client.emit('location:error', { code: 'LOCATION_UPDATE_TOO_FREQUENT' });
      return;
    }
    if (!this.isValidLocation(payload)) {
      client.emit('location:error', { code: 'INVALID_LOCATION' });
      return;
    }

    client.data.lastLocationAt = now;
    const location = {
      userId: user.id,
      shareId: client.data.locationShareId as string,
      latitude: payload.latitude,
      longitude: payload.longitude,
      ...(payload.accuracy !== undefined && { accuracy: payload.accuracy }),
      updatedAt: new Date(now).toISOString(),
    };
    const shareId = client.data.locationShareId as string;
    await Promise.all([
      this.redis.set(this.shareKey(shareId), JSON.stringify({ userId: user.id, shareId }), LOCATION_TTL_SECONDS),
      this.redis.set(this.locationKey(shareId), JSON.stringify(location), LOCATION_TTL_SECONDS),
    ]);
    await this.redis.sadd('active_location_shares', shareId);
    this.namespace.to(ADMIN_LOCATION_ROOM).emit('location:update', location);
    client.emit('location:accepted', { shareId, updatedAt: location.updatedAt });
  }

  @SubscribeMessage('location:share:stop')
  async stopLocationSharing(@ConnectedSocket() client: Socket): Promise<void> {
    await this.stopSharing(client, true);
  }

  /** Server-side entry point for non-sensitive, user-scoped real-time notifications. */
  notifyUser(userId: string, event: string, payload: Record<string, unknown>): void {
    this.namespace.to(`user:${userId}`).emit(event, payload);
  }

  private async authenticate(client: Socket): Promise<void> {
    const origin = client.handshake.headers.origin;
    if (!isAllowedOrigin(typeof origin === 'string' ? origin : undefined)) {
      throw new Error('Origin is not allowed');
    }

    const authToken = client.handshake.auth?.token;
    const header = client.handshake.headers.authorization;
    const bearer = typeof header === 'string' ? header.replace(/^Bearer\s+/i, '') : undefined;
    const token = typeof authToken === 'string' ? authToken : bearer;
    if (!token) throw new Error('Missing access token');

    const secret = this.config.get<string>('jwt.accessSecret');
    if (!secret) throw new Error('JWT is not configured');
    const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, { secret });
    if (!payload.sub || !payload.iat || !payload.exp) throw new Error('Invalid access token');

    const ip = normalizeIpAddress(client.handshake.address);
    if (ip && await this.ipBlockService.isBlocked(ip)) throw new Error('IP address is blocked');

    const logoutTime = await this.redis.get(`user_logout:${payload.sub}`);
    if (logoutTime && payload.iat * 1000 < Number.parseInt(logoutTime, 10)) {
      throw new Error('Access token has been revoked');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, status: true },
    });
    if (!user || user.status !== UserStatus.ACTIVE) throw new Error('Account is unavailable');
    client.data.user = { id: user.id, role: user.role } satisfies SocketUser;
    client.data.tokenExpiresAt = payload.exp * 1000;
  }

  private isValidLocation(value: unknown): value is LocationPayload {
    if (!isRecord(value)) return false;
    const { latitude, longitude, accuracy } = value;
    return typeof latitude === 'number' && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
      && typeof longitude === 'number' && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
      && (accuracy === undefined || (typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= 10000));
  }

  private httpMessage(error: HttpException): string {
    const response = error.getResponse();
    if (typeof response === 'string') return response;
    if (isRecord(response) && typeof response.message === 'string') return response.message;
    if (isRecord(response) && Array.isArray(response.message)) return response.message.join('; ');
    return error.message;
  }

  private async stopSharing(client: Socket, notifyClient: boolean): Promise<void> {
    const user = client.data.user as SocketUser | undefined;
    const shareId = client.data.locationShareId as string | undefined;
    if (!user || !shareId) return;
    client.data.locationSharing = false;
    delete client.data.locationShareId;
    await Promise.all([
      this.redis.del(this.shareKey(shareId)),
      this.redis.del(this.locationKey(shareId)),
      this.redis.srem('active_location_shares', shareId),
    ]);
    this.namespace?.to(ADMIN_LOCATION_ROOM).emit('location:sharing:stopped', {
      userId: user.id,
      shareId,
      stoppedAt: new Date().toISOString(),
    });
    if (notifyClient) client.emit('location:sharing:stopped', { shareId });
  }

  private shareKey(shareId: string): string {
    return `location_share:${shareId}`;
  }

  private locationKey(shareId: string): string {
    return `live_location:${shareId}`;
  }
}
