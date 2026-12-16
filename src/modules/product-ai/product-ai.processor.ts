import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job, Queue } from 'bullmq';
import { randomUUID } from 'crypto';
import {
  AiSessionStatus,
  ImageConsentStatus,
  MediaAssetStatus,
} from '../../../prisma/generated/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../shared/storage/storage.service';
import { GeminiAiService } from './gemini-ai.service';
import {
  AI_CLEANUP_JOB,
  PRODUCT_AI_QUEUE,
  TRY_ON_JOB,
} from './product-ai.service';

interface TryOnJobData {
  sessionId: string;
  referenceAssetId?: string;
}
interface CleanupJobData {
  sessionId: string;
}

@Injectable()
@Processor(PRODUCT_AI_QUEUE, { concurrency: 2 })
export class ProductAiProcessor extends WorkerHost {
  private readonly logger = new Logger(ProductAiProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly gemini: GeminiAiService,
    private readonly config: ConfigService,
    @InjectQueue(PRODUCT_AI_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async process(job: Job<TryOnJobData | CleanupJobData>): Promise<void> {
    if (job.name === TRY_ON_JOB)
      return this.processTryOn(job as Job<TryOnJobData>);
    if (job.name === AI_CLEANUP_JOB)
      return this.cleanup(job as Job<CleanupJobData>);
    throw new Error(`Unsupported product AI job: ${job.name}`);
  }

  private async processTryOn(job: Job<TryOnJobData>) {
    const { sessionId, referenceAssetId } = job.data;
    const session = await this.prisma.aiTryOnSession.findUnique({
      where: { id: sessionId },
      include: {
        sourceImage: { include: { consent: true } },
        products: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                media: {
                  where: { mediaType: 'IMAGE' },
                  orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
                  select: { imageUrl: true, variantId: true, isPrimary: true },
                },
              },
            },
          },
        },
      },
    });
    const referenceAsset = referenceAssetId
      ? await this.prisma.jewelryTryOnAsset.findFirst({
          where: { id: referenceAssetId, isActive: true, isApproved: true },
        })
      : null;
    if (
      !session ||
      !session.userId ||
      !session.sourceImage ||
      !session.products.length
    ) {
      throw new Error('Try-on job data is incomplete or no longer eligible');
    }
    const sessionProduct = session.products[0];
    const productImage = sessionProduct.product.media.find(
      (media) => media.variantId && media.variantId === sessionProduct.variantId,
    ) ?? sessionProduct.product.media.find((media) => media.isPrimary) ?? sessionProduct.product.media[0];
    if (!referenceAsset && !productImage) {
      throw new Error('Try-on reference and public product image are both unavailable');
    }
    if (session.expiresAt && session.expiresAt <= new Date()) {
      await this.expireSession(
        session.id,
        session.sourceImage.imageUrl,
        session.sourceImage.id,
      );
      return;
    }
    if (
      session.sourceImage.consent.status !== ImageConsentStatus.GRANTED ||
      (session.sourceImage.consent.expiresAt &&
        session.sourceImage.consent.expiresAt <= new Date())
    ) {
      await this.expireSession(
        session.id,
        session.sourceImage.imageUrl,
        session.sourceImage.id,
      );
      return;
    }

    await this.prisma.aiTryOnSession.update({
      where: { id: sessionId },
      data: { status: AiSessionStatus.PROCESSING, startedAt: new Date() },
    });
    await this.prisma.userUploadedImage.update({
      where: { id: session.sourceImage.id },
      data: { status: MediaAssetStatus.PROCESSING },
    });

    let generatedKey: string | undefined;
    try {
      const [userPhoto, jewelryReference] = await Promise.all([
        this.storage.readPrivate(session.sourceImage.imageUrl),
        referenceAsset
          ? this.storage.readPrivate(referenceAsset.assetUrl).then((buffer) => ({
              buffer,
              mimeType: referenceAsset.assetUrl.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg',
            }))
          : this.storage.readPublicImage(productImage!.imageUrl),
      ]);
      const options =
        session.options && typeof session.options === 'object'
          ? (session.options as {
              outfitMode?: 'PRESERVE_OUTFIT' | 'STYLE_OUTFIT';
            })
          : {};
      const result = await this.gemini.generateTryOnImage({
        userImage: userPhoto,
        userMimeType: session.sourceImage.mimeType,
        jewelryImage: jewelryReference.buffer,
        jewelryMimeType: jewelryReference.mimeType,
        jewelryName: session.products[0].product.name,
        outfitMode:
          options.outfitMode === 'STYLE_OUTFIT'
            ? 'STYLE_OUTFIT'
            : 'PRESERVE_OUTFIT',
      });
      const generatedFile = await this.storage.savePrivate(
        {
          buffer: result.bytes,
          mimetype: result.mimeType,
          originalname: 'try-on-output.jpg',
        } as Express.Multer.File,
        `users/${session.userId}/try-on-results`,
      );
      generatedKey = generatedFile.key;
      const studioSettings = await this.prisma.aiStudioSetting.findUnique({ where: { id: 1 }, select: { generatedImageRetentionDays: true } });
      const retentionDays = Math.min(Math.max(
        studioSettings?.generatedImageRetentionDays ?? Number(this.config.get<string>('AI_GENERATED_RETENTION_DAYS', '30')),
        1,
      ), 90);
      const expiration = new Date(
        Date.now() + retentionDays * 24 * 60 * 60 * 1000,
      );
      const imageId = randomUUID();
      await this.prisma.$transaction(async (tx) => {
        const activeSession = await tx.aiTryOnSession.findFirst({
          where: { id: sessionId, status: AiSessionStatus.PROCESSING },
          select: { id: true },
        });
        const activeConsent = await tx.userImageConsent.findFirst({
          where: {
            id: session.sourceImage!.consentId,
            status: ImageConsentStatus.GRANTED,
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
          },
          select: { id: true },
        });
        if (!activeSession || !activeConsent) {
          throw new Error(
            'Try-on session or photo consent was revoked before completion',
          );
        }
        const image = await tx.aiGeneratedImage.create({
          data: {
            id: imageId,
            sessionId,
            imageUrl: generatedFile.key,
            mimeType: generatedFile.mimeType,
            status: MediaAssetStatus.READY,
            expiresAt: expiration,
            products: {
              create: {
                productId: session.products[0].productId,
                variantId: session.products[0].variantId,
              },
            },
          },
          select: { id: true },
        });
        await tx.aiTryOnSession.update({
          where: { id: sessionId },
          data: { status: AiSessionStatus.COMPLETED, completedAt: new Date() },
        });
        await tx.userUploadedImage.update({
          where: { id: session.sourceImage!.id },
          data: { status: MediaAssetStatus.DELETED, deletedAt: new Date() },
        });
        await tx.userImageConsent.update({
          where: { id: session.sourceImage!.consentId },
          data: { status: ImageConsentStatus.EXPIRED, expiresAt: new Date() },
        });
        return image;
      });
      await this.storage.deletePrivate(session.sourceImage.imageUrl);
      const delay = Math.max(expiration.getTime() - Date.now(), 1000);
      try {
        await this.queue.add(
          AI_CLEANUP_JOB,
          { sessionId },
          { delay, removeOnComplete: 1000, removeOnFail: 1000 },
        );
      } catch (error) {
        // Do not turn a successfully generated image into a failed session if cleanup scheduling is temporarily unavailable.
        this.logger.error(
          `Could not schedule retention cleanup for try-on session ${sessionId}`,
        );
      }
    } catch (error) {
      if (generatedKey) await this.storage.deletePrivate(generatedKey);
      const isFinalAttempt =
        job.attemptsMade + 1 >= Number(job.opts.attempts ?? 1);
      if (isFinalAttempt) {
        const hitProviderLimit =
          error instanceof Error && /HTTP 429\b/.test(error.message);
        await this.prisma.aiTryOnSession.updateMany({
          where: { id: sessionId, status: AiSessionStatus.PROCESSING },
          data: {
            status: AiSessionStatus.FAILED,
            completedAt: new Date(),
            errorCode: hitProviderLimit ? 'AI_PROVIDER_LIMIT' : 'TRY_ON_FAILED',
            errorMessage: hitProviderLimit
              ? 'The AI image service is rate-limited or has reached its usage quota. Check Gemini billing and usage limits, then try again.'
              : 'The AI service could not generate your preview. Please try again later.',
          },
        });
        await this.prisma.userUploadedImage.updateMany({
          where: {
            id: session.sourceImage.id,
            status: MediaAssetStatus.PROCESSING,
          },
          data: { status: MediaAssetStatus.DELETED, deletedAt: new Date() },
        });
        await this.storage.deletePrivate(session.sourceImage.imageUrl);
        await this.prisma.userImageConsent.updateMany({
          where: {
            id: session.sourceImage.consentId,
            status: ImageConsentStatus.GRANTED,
          },
          data: { status: ImageConsentStatus.EXPIRED, expiresAt: new Date() },
        });
      }
      this.logger.warn(
        `Jewelry try-on failed for session ${sessionId} (attempt ${job.attemptsMade + 1})`,
      );
      throw error;
    }
  }

  private async cleanup(job: Job<CleanupJobData>) {
    const session = await this.prisma.aiTryOnSession.findUnique({
      where: { id: job.data.sessionId },
      include: { images: { where: { deletedAt: null } }, sourceImage: true },
    });
    if (!session) return;
    const now = new Date();
    let nextExpiry: Date | undefined;
    for (const image of session.images) {
      if (image.expiresAt && image.expiresAt > now) {
        if (!nextExpiry || image.expiresAt < nextExpiry)
          nextExpiry = image.expiresAt;
        continue;
      }
      const isSaved = await this.prisma.userSavedLook.count({
        where: { generatedImageId: image.id },
      });
      if (isSaved) {
        const extended = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        await this.prisma.aiGeneratedImage.update({
          where: { id: image.id },
          data: { expiresAt: extended },
        });
        if (!nextExpiry || extended < nextExpiry) nextExpiry = extended;
        continue;
      }
      await this.storage.deletePrivate(image.imageUrl);
      await this.prisma.aiGeneratedImage.update({
        where: { id: image.id },
        data: { status: MediaAssetStatus.DELETED, deletedAt: now },
      });
    }
    if (session.sourceImage && session.sourceImage.deletedAt === null) {
      await this.storage.deletePrivate(session.sourceImage.imageUrl);
      await this.prisma.userUploadedImage.update({
        where: { id: session.sourceImage.id },
        data: { status: MediaAssetStatus.DELETED, deletedAt: now },
      });
    }
    if (nextExpiry) {
      await this.queue.add(
        AI_CLEANUP_JOB,
        { sessionId: session.id },
        {
          delay: Math.max(nextExpiry.getTime() - Date.now(), 1000),
          removeOnComplete: 1000,
          removeOnFail: 1000,
        },
      );
    } else {
      await this.prisma.aiTryOnSession.update({
        where: { id: session.id },
        data: { status: AiSessionStatus.EXPIRED },
      });
    }
  }

  private async expireSession(
    sessionId: string,
    imageKey: string,
    imageId: string,
  ) {
    await this.storage.deletePrivate(imageKey);
    const now = new Date();
    await this.prisma.userUploadedImage.updateMany({
      where: { id: imageId, status: { not: MediaAssetStatus.DELETED } },
      data: { status: MediaAssetStatus.DELETED, deletedAt: now },
    });
    const source = await this.prisma.userUploadedImage.findUnique({
      where: { id: imageId },
      select: { consentId: true },
    });
    if (source)
      await this.prisma.userImageConsent.updateMany({
        where: { id: source.consentId, status: ImageConsentStatus.GRANTED },
        data: { status: ImageConsentStatus.EXPIRED, expiresAt: now },
      });
    await this.prisma.aiTryOnSession.updateMany({
      where: { id: sessionId, status: { not: AiSessionStatus.DELETED } },
      data: { status: AiSessionStatus.EXPIRED, completedAt: now },
    });
  }
}
