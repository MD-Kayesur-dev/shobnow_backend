import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CosmeticChatRole,
  ProductCategoryType,
  ProductStatus,
  Prisma,
} from '../../../prisma/generated/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ResponseHelper } from '../../common/helpers/response.helper';
import { CosmeticChatDto } from './dto/product-ai.dto';
import { GeminiAiService } from './gemini-ai.service';

const WELCOME_MESSAGE =
  'Hi! How can I help you today? Tell me about your skin and what you are looking for. You may also share your age or upload a photo if you choose.';
const COSMETIC_SAFETY_NOTICE =
  'Suggestions are based on the product information available in the catalog and are not a medical diagnosis. Please check the full ingredient label; consult a dermatologist for persistent or serious skin concerns.';

@Injectable()
export class CosmeticChatService {
  private readonly logger = new Logger(CosmeticChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gemini: GeminiAiService,
    private readonly config: ConfigService,
  ) {}

  greeting() {
    return ResponseHelper.success(
      { greeting: WELCOME_MESSAGE },
      'Cosmetics assistant greeting',
    );
  }

  async transcribeSpeech(audio: Buffer, mimeType: string): Promise<string> {
    if (!this.gemini.isConfigured) {
      throw new ServiceUnavailableException(
        'Voice transcription is unavailable; configure GEMINI_API_KEY.',
      );
    }
    return this.gemini.transcribeSpeech(audio, mimeType);
  }

  async chat(
    userId: string | null,
    dto: CosmeticChatDto,
    photo?: Express.Multer.File,
    onProgress?: (progress: {
      stage: string;
      message: string;
      progress: number;
    }) => void,
  ) {
    const message = dto.message?.trim() ?? '';
    if (!message && !photo)
      throw new BadRequestException('Send a message or upload a photo');
    if (!this.gemini.isConfigured) {
      throw new ServiceUnavailableException(
        'Cosmetics AI chat is unavailable; configure GEMINI_API_KEY',
      );
    }
    if (photo) {
      if (dto.photoConsent !== true)
        throw new BadRequestException(
          'Explicit photo-processing consent is required',
        );
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(photo.mimetype)) {
        throw new BadRequestException('Upload a JPEG, PNG, or WebP photo');
      }
      const maxBytes = Number(
        this.config.get<string>('AI_COSMETIC_CHAT_MAX_UPLOAD_BYTES', '5242880'),
      );
      if (!Number.isFinite(maxBytes) || photo.size > maxBytes) {
        throw new BadRequestException(
          `Photo must be ${Math.floor(maxBytes / 1024 / 1024)} MB or smaller`,
        );
      }
      if (
        this.config.get<string>('AI_PRIVATE_PROCESSING_CONFIRMED') !== 'true'
      ) {
        throw new ServiceUnavailableException(
          'Photo analysis is currently disabled on this server. The store owner must enable it after confirming the Gemini account data-processing terms. Your photo was not sent.',
        );
      }
    }

    let sessionId = userId ? dto.sessionId : undefined;
    if (sessionId && userId) {
      const owned = await this.prisma.cosmeticChatSession.findFirst({
        where: { id: sessionId, userId },
        select: { id: true },
      });
      if (!owned) throw new NotFoundException('Cosmetics chat session');
    }

    const previous = sessionId
      ? await this.prisma.cosmeticChatMessage
          .findMany({
            where: { sessionId },
            orderBy: { createdAt: 'desc' },
            take: 12,
            select: { role: true, content: true, productIds: true },
          })
          .then((rows) => rows.reverse())
      : [];
    const history = previous.length ? previous.map((row) => ({
      role:
        row.role === CosmeticChatRole.ASSISTANT
          ? ('model' as const)
          : ('user' as const),
      text: `${row.content}${row.productIds.length ? `\nPreviously recommended product IDs: ${row.productIds.join(', ')}` : ''}`.slice(
        0,
        3000,
      ),
    })) : (dto.history ?? []).map((turn) => ({
      role: turn.role === 'assistant' ? ('model' as const) : ('user' as const),
      text: turn.text.slice(0, 1000),
    }));
    const photoInput = photo
      ? { bytes: photo.buffer, mimeType: photo.mimetype }
      : undefined;

    let candidates: Array<{ id: string }> = [];
    let externalSources: Array<{ title: string; url: string }> = [];
    let vectorSearchUsed = false;
    let answer: { reply: string; productIds: string[] };
    try {
      onProgress?.({
        stage: 'understanding',
        message: 'Understanding your request...',
        progress: 20,
      });
      // Photos are sent to Gemini for this request only; this service does not persist them.
      const profile = await this.gemini.generateCosmeticProfile({
        message,
        age: dto.age,
        skinType: dto.skinType,
        history,
        photo: photoInput,
      });
      const explicitProductRequest = this.isExplicitProductRequest(
        message,
        history,
      );
      const intent = explicitProductRequest
        ? 'PRODUCT_SEARCH'
        : profile.intent === 'CLARIFICATION'
          ? 'CLARIFICATION'
          : 'GENERAL_CONVERSATION';
      const safeProfile = {
        intent,
        searchText:
          typeof profile.searchText === 'string'
            ? profile.searchText.slice(0, 1000)
            : message.slice(0, 1000),
        skinType:
          typeof profile.skinType === 'string' && profile.skinType.trim()
            ? profile.skinType.trim().slice(0, 80)
            : null,
        concerns: this.cleanList(profile.concerns, 20),
        excludedIngredients: this.cleanList(profile.excludedIngredients, 30),
      };

      if (intent !== 'PRODUCT_SEARCH') {
        onProgress?.({
          stage: 'replying',
          message: 'Preparing a helpful response...',
          progress: 75,
        });
        answer = await this.gemini.generateCosmeticReply({
          message,
          age: dto.age,
          skinType: dto.skinType,
          profile: safeProfile,
          history,
          candidates: [],
          intent,
        });
      } else {
        onProgress?.({
          stage: 'searching',
          message: 'Checking matching products in the catalog...',
          progress: 55,
        });
        const retrieval = await this.findCandidates(safeProfile, message);
        candidates = retrieval.candidates;
        vectorSearchUsed = retrieval.vectorSearchUsed;
        if (candidates.length) {
          onProgress?.({
            stage: 'replying',
            message: 'Preparing a reply from the matching products...',
            progress: 75,
          });
          answer = await this.gemini.generateCosmeticReply({
            message,
            age: dto.age,
            skinType: dto.skinType,
            profile: safeProfile,
            history,
            candidates,
            intent: 'PRODUCT_SEARCH',
          });
        } else {
          onProgress?.({
            stage: 'replying',
            message:
              'No suitable catalog match yet. Checking reliable product sources...',
            progress: 75,
          });
          try {
            const webAnswer = await this.gemini.searchExternalCosmetics({
              message,
              profile: safeProfile,
            });
            externalSources = webAnswer.sources;
            const phoneLine = this.supportContactLine(message);
            if (webAnswer.reply && webAnswer.sources.length) {
              answer = {
                reply: `${webAnswer.reply}${phoneLine}`,
                productIds: [],
              };
            } else {
              answer = await this.gemini.generateCosmeticReply({
                message,
                age: dto.age,
                skinType: dto.skinType,
                profile: safeProfile,
                history,
                candidates: [],
                intent: 'PRODUCT_SEARCH',
                externalSearchUnavailable: true,
              });
              answer.reply += phoneLine;
            }
          } catch {
            this.logger.warn(
              'Google-grounded cosmetics search failed; preparing a transparent fallback reply.',
            );
            const phoneLine = this.supportContactLine(message);
            try {
              answer = await this.gemini.generateCosmeticReply({
                message,
                age: dto.age,
                skinType: dto.skinType,
                profile: safeProfile,
                history,
                candidates: [],
                intent: 'PRODUCT_SEARCH',
                externalSearchUnavailable: true,
              });
              answer.reply += phoneLine;
            } catch {
              answer = {
                reply: this.externalSearchFallback(message) + phoneLine,
                productIds: [],
              };
            }
          }
        }
      }
    } catch (error) {
      const errorName = error instanceof Error ? error.name : 'UnknownError';
      this.logger.warn(
        `Cosmetics assistant processing failed (${errorName}); returning a safe fallback.`,
      );
      answer = {
        reply:
          this.aiUnavailableFallback(message) +
          this.supportContactLine(message),
        productIds: [],
      };
      candidates = [];
      externalSources = [];
      vectorSearchUsed = false;
    }

    onProgress?.({
      stage: 'saving',
      message: 'Saving this conversation...',
      progress: 92,
    });

    const candidateIds = new Set(candidates.map((candidate) => candidate.id));
    const productIds = [
      ...new Set(
        (Array.isArray(answer.productIds) ? answer.productIds : []).filter(
          (id): id is string => typeof id === 'string' && candidateIds.has(id),
        ),
      ),
    ].slice(0, 1);
    const sourceNotes = externalSources.length
      ? `\n\n${/[\u0980-\u09FF]/.test(message) ? 'তথ্যসূত্র' : 'Google sources'}:\n${externalSources.map((source) => `${source.title}: ${source.url}`).join('\n')}`
      : '';
    const draftReply =
      typeof answer.reply === 'string' && answer.reply.trim()
        ? `${answer.reply.trim()}${sourceNotes}`.slice(0, 6000)
        : 'I could not find enough information to make a reliable suggestion. Could you tell me a little more about your skin and what you are looking for?';
    const reply = await this.gemini.matchReplyLanguage(message, draftReply);
    const storedUserMessage =
      message || '[Photo uploaded for temporary visual analysis]';

    if (userId && sessionId) {
      await this.prisma.$transaction([
        this.prisma.cosmeticChatMessage.create({
          data: {
            sessionId,
            role: CosmeticChatRole.USER,
            content: storedUserMessage,
          },
        }),
        this.prisma.cosmeticChatMessage.create({
          data: {
            sessionId,
            role: CosmeticChatRole.ASSISTANT,
            content: reply,
            productIds,
          },
        }),
        this.prisma.cosmeticChatSession.update({
          where: { id: sessionId },
          data: { lastMessageAt: new Date() },
        }),
      ]);
    } else if (userId) {
      const session = await this.prisma.cosmeticChatSession.create({
        data: {
          userId,
          messages: {
            create: [
              { role: CosmeticChatRole.USER, content: storedUserMessage },
              { role: CosmeticChatRole.ASSISTANT, content: reply, productIds },
            ],
          },
        },
        select: { id: true },
      });
      sessionId = session.id;
    }

    return ResponseHelper.success(
      {
        sessionId: sessionId ?? null,
        reply,
        recommendations: productIds.map((productId) => ({ productId })),
        safetyNotice: COSMETIC_SAFETY_NOTICE,
        retrieval: { vectorSearchUsed },
      },
      'Cosmetics assistant replied',
    );
  }

  async listSessions(userId: string) {
    const sessions = await this.prisma.cosmeticChatSession.findMany({
      where: { userId },
      orderBy: { lastMessageAt: 'desc' },
      take: 50,
      select: {
        id: true,
        createdAt: true,
        updatedAt: true,
        lastMessageAt: true,
        messages: {
          where: { role: CosmeticChatRole.USER },
          orderBy: { createdAt: 'asc' },
          take: 1,
          select: { role: true, content: true, productIds: true },
        },
      },
    });
    return ResponseHelper.success(
      sessions,
      'Cosmetics chat sessions retrieved',
    );
  }

  async getSession(userId: string, sessionId: string) {
    const session = await this.prisma.cosmeticChatSession.findFirst({
      where: { id: sessionId, userId },
      select: {
        id: true,
        createdAt: true,
        updatedAt: true,
        messages: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            role: true,
            content: true,
            productIds: true,
            createdAt: true,
          },
        },
      },
    });
    if (!session) throw new NotFoundException('Cosmetics chat session');
    return ResponseHelper.success(session, 'Cosmetics chat session retrieved');
  }

  async deleteSession(userId: string, sessionId: string) {
    const session = await this.prisma.cosmeticChatSession.findFirst({
      where: { id: sessionId, userId },
      select: { id: true },
    });
    if (!session) throw new NotFoundException('Cosmetics chat session');
    await this.prisma.cosmeticChatSession.delete({ where: { id: sessionId } });
    return ResponseHelper.success(
      null,
      'Cosmetics chat session and its messages deleted',
    );
  }

  private cleanList(items: unknown, max: number): string[] {
    if (!Array.isArray(items)) return [];
    return [
      ...new Set(
        items
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim().slice(0, 100))
          .filter(Boolean),
      ),
    ].slice(0, max);
  }

  private isExplicitProductRequest(
    message: string,
    history: Array<{ role: 'user' | 'model'; text: string }>,
  ): boolean {
    const productTerms =
      /\b(products?|cosmetics?|skincare products?|serums?|moisturizers?|cleanser|sunscreen|foundation|lipstick)\b|প্রোডাক্ট|পণ্য|কসমেটিক|সিরাম|ময়েশ্চারাইজার|ক্লিনজার|সানস্ক্রিন|ফাউন্ডেশন|লিপস্টিক/i;
    const requestActions =
      /\b(show|find|recommend|suggest|list|available|have|buy|order|use|should i use|can i use)\b|দেখাও|দাও|সাজেস্ট|সুপারিশ|আছে কি|আছে কিনা|কিনতে|ব্যবহার করব|ব্যবহার করতে পারি|ব্যবহার করা উচিত/i;
    const directUseQuestion =
      /\bwhat (?:product|cosmetic|skincare product) (?:can|should) i use\b|\bwhat should i use\b|কোন(?: )?(?:প্রোডাক্ট|পণ্য|কসমেটিক)?(?: )?ব্যবহার(?: )?(?:করব|করতে পারি|করা উচিত)/i;

    if (productTerms.test(message) && requestActions.test(message)) return true;
    if (directUseQuestion.test(message)) return true;

    const previousAssistantTurn = history.at(-1);
    if (previousAssistantTurn?.role !== 'model') return false;
    const previousUserRequest = [...history]
      .reverse()
      .find((turn) => turn.role === 'user');
    return Boolean(
      previousUserRequest &&
      productTerms.test(previousUserRequest.text) &&
      requestActions.test(previousUserRequest.text) &&
      /[?؟]/.test(previousAssistantTurn.text),
    );
  }

  private aiUnavailableFallback(message: string): string {
    if (/[\u0980-\u09FF]/.test(message)) {
      return '\u0986\u09aa\u09a8\u09be\u09b0\u0020\u0995\u09a5\u09be\u099f\u09be\u0020\u09ac\u09c1\u099d\u09a4\u09c7\u0020\u09aa\u09be\u09b0\u099b\u09bf\u0964\u0020\u098f\u0987\u0020\u09ae\u09c1\u09b9\u09c2\u09b0\u09cd\u09a4\u09c7\u0020\u09b8\u09b9\u0995\u09be\u09b0\u09c0\u099f\u09bf\u0020\u0989\u09a4\u09cd\u09a4\u09b0\u0020\u09a4\u09c8\u09b0\u09bf\u0020\u0995\u09b0\u09a4\u09c7\u0020\u09b8\u09ae\u09b8\u09cd\u09af\u09be\u09df\u0020\u09aa\u09dc\u09c7\u099b\u09c7\u002c\u0020\u09a4\u09be\u0987\u0020\u0985\u09a8\u09c1\u09ae\u09be\u09a8\u0020\u0995\u09b0\u09c7\u0020\u09aa\u09a3\u09cd\u09af\u09c7\u09b0\u0020\u09aa\u09b0\u09be\u09ae\u09b0\u09cd\u09b6\u0020\u09a6\u09bf\u099a\u09cd\u099b\u09bf\u0020\u09a8\u09be\u0964\u0020\u0995\u09bf\u099b\u09c1\u0995\u09cd\u09b7\u09a3\u0020\u09aa\u09b0\u0020\u0986\u09ac\u09be\u09b0\u0020\u099a\u09c7\u09b7\u09cd\u099f\u09be\u0020\u0995\u09b0\u09c1\u09a8\u003b\u0020\u099a\u09be\u0987\u09b2\u09c7\u0020\u0986\u09aa\u09a8\u09be\u09b0\u0020\u09a4\u09cd\u09ac\u0995\u09c7\u09b0\u0020\u09a7\u09b0\u09a8\u0020\u0993\u0020\u09ae\u09c2\u09b2\u0020\u0989\u09a6\u09cd\u09ac\u09c7\u0997\u099f\u09bf\u0020\u098f\u0995\u09b8\u09be\u09a5\u09c7\u0020\u09b2\u09bf\u0996\u09c1\u09a8\u0964';
    }
    if (this.isBanglish(message)) {
      return 'Apnar kothata bujhte parchi. Ei muhurte assistant uttor toiri korte somossa hocche, tai guess kore product suggest korchi na. Ektu pore abar try korun; apnar skin type ar main concern ekshathe janale ami aro bhalo bhabe help korte parbo.';
    }
    return 'I understand what you are asking. The assistant is having trouble preparing a reliable answer right now, so I do not want to guess at a product. Please try again shortly; sharing your skin type and main concern together will help me give you a more useful answer.';
  }

  private isBanglish(message: string): boolean {
    return /(?:^|\b)(ami|amar|amake|tumi|apni|eta|ata|ki|kothay|kivabe|kemon|chai|lagbe|hobe|korbo|koro|korchi|dorkar|ache|nai|hoy|bhalo|sundor|dekhte|dite|dao|den|bolun|salam)(?:\b|$)/i.test(
      message,
    );
  }

  private supportContactLine(message: string): string {
    const phone = this.config.get<string>('SUPPORT_PHONE', '').trim();
    if (!phone) return '';
    if (/[\u0980-\u09FF]/.test(message)) {
      return (
        '\n\n\u0986\u09b0\u0993\u0020\u09b8\u09b9\u09be\u09af\u09bc\u09a4\u09be\u09b0\u0020\u099c\u09a8\u09cd\u09af\u0020\u0053\u0068\u006f\u0070\u0020\u004e\u006f\u0077\u002d\u098f\u0020\u09af\u09cb\u0997\u09be\u09af\u09cb\u0997\u0020\u0995\u09b0\u09c1\u09a8\u003a ' +
        phone
      );
    }
    return this.isBanglish(message)
      ? '\n\nAro help-er jonno Shop Now-e contact korun: ' + phone
      : '\n\nFor help, contact Shop Now at: ' + phone;
  }

  private externalSearchFallback(message: string): string {
    if (/[\u0980-\u09FF]/.test(message)) {
      return '\u0986\u09aa\u09a8\u09be\u09b0\u0020\u0995\u09a5\u09be\u099f\u09be\u0020\u09ac\u09c1\u099d\u09a4\u09c7\u0020\u09aa\u09be\u09b0\u099b\u09bf\u0964\u0020\u0053\u0068\u006f\u0070\u0020\u004e\u006f\u0077\u002d\u098f\u09b0\u0020\u0995\u09cd\u09af\u09be\u099f\u09be\u09b2\u0997\u09c7\u0020\u0989\u09aa\u09af\u09c1\u0995\u09cd\u09a4\u0020\u09aa\u09a3\u09cd\u09af\u0020\u09aa\u09be\u0987\u09a8\u09bf\u002c\u0020\u0986\u09b0\u0020\u098f\u0987\u0020\u09ae\u09c1\u09b9\u09c2\u09b0\u09cd\u09a4\u09c7\u0020\u09ac\u09be\u0987\u09b0\u09c7\u09b0\u0020\u09aa\u09a3\u09cd\u09af\u0020\u09af\u09be\u099a\u09be\u0987\u0020\u0995\u09b0\u09be\u0020\u09af\u09be\u099a\u09cd\u099b\u09c7\u0020\u09a8\u09be\u0964\u0020\u09af\u09be\u099a\u09be\u0987\u0020\u099b\u09be\u09a1\u09bc\u09be\u0020\u09aa\u09a3\u09cd\u09af\u09c7\u09b0\u0020\u09a8\u09be\u09ae\u0020\u09ac\u09b2\u09c7\u0020\u09ad\u09c1\u09b2\u0020\u09aa\u09b0\u09be\u09ae\u09b0\u09cd\u09b6\u0020\u09a6\u09bf\u09a4\u09c7\u0020\u099a\u09be\u0987\u0020\u09a8\u09be\u0964\u0020\u0986\u09aa\u09a8\u09be\u09b0\u0020\u09a4\u09cd\u09ac\u0995\u09c7\u09b0\u0020\u09a7\u09b0\u09a8\u0020\u09ac\u09be\u0020\u0995\u09cb\u09a8\u0020\u0989\u09aa\u09be\u09a6\u09be\u09a8\u0020\u098f\u09a1\u09bc\u09bf\u09af\u09bc\u09c7\u0020\u099a\u09b2\u09c7\u09a8\u0020\u099c\u09be\u09a8\u09be\u09b2\u09c7\u0020\u0986\u09ae\u09bf\u0020\u0986\u09b0\u0993\u0020\u09a8\u09bf\u09b0\u09cd\u09a6\u09bf\u09b7\u09cd\u099f\u09ad\u09be\u09ac\u09c7\u0020\u0996\u09c1\u0981\u099c\u09c7\u0020\u09a6\u09c7\u0996\u09ac\u0964';
    }
    if (this.isBanglish(message)) {
      return 'Apnar kothata bujhte parchi. Shop Now catalog-e ekhono suitable product paini, ar baire theke product verify kora jacche na. Verify na kore kono product-er naam bole bhul guide korte chai na. Apnar skin type ba kon ingredient avoid koren bolle ami abar khuje dekhbo.';
    }
    return 'I understand what you are looking for. I could not find a suitable product in the Shop Now catalog, and I cannot verify outside products right now. I do not want to guess and give you unreliable advice. If you share your skin type or an ingredient you avoid, I can try a more focused search.';
  }
  private async findCandidates(
    profile: {
      searchText: string;
      skinType: string | null;
      concerns: string[];
      excludedIngredients: string[];
    },
    userMessage: string,
  ) {
    const exclusions = profile.excludedIngredients;
    const exclusionFilters: Prisma.ProductWhereInput[] = exclusions.flatMap(
      (term) => [
        {
          productIngredients: {
            none: {
              ingredient: {
                OR: [
                  { name: { contains: term, mode: 'insensitive' as const } },
                  {
                    inciName: { contains: term, mode: 'insensitive' as const },
                  },
                ],
              },
            },
          },
        },
        {
          NOT: {
            cosmeticDetails: {
              is: {
                ingredientsLabel: {
                  contains: term,
                  mode: 'insensitive' as const,
                },
              },
            },
          },
        },
      ],
    );
    const where: Prisma.ProductWhereInput = {
      productCategory: ProductCategoryType.COSMETICS,
      status: ProductStatus.ACTIVE,
      isActive: true,
      isDeleted: false,
      AND: exclusionFilters,
    };

    let orderedIds: string[] = [];
    if (
      this.gemini.isConfigured &&
      this.config.get<string>(
        'AI_COSMETIC_CHAT_VECTOR_SEARCH_ENABLED',
        'true',
      ) !== 'false'
    ) {
      try {
        const embedding = await this.gemini.embed(
          profile.searchText || userMessage,
          'RETRIEVAL_QUERY',
        );
        if (embedding) {
          const vector = `[${embedding.join(',')}]`;
          const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
            SELECT p.id
            FROM product_embeddings e
            INNER JOIN products p ON p.id = e.product_id
            WHERE p.product_type = 'COSMETICS'
              AND p.status = 'ACTIVE' AND p."isActive" = true AND p."isDeleted" = false
              AND e.model = ${this.config.get<string>('GEMINI_EMBEDDING_MODEL', 'gemini-embedding-2')}
              AND e.embedding IS NOT NULL
              AND e.embedding_version = (
                SELECT MAX(latest.embedding_version)
                FROM product_embeddings latest
                WHERE latest.product_id = p.id AND latest.model = e.model
              )
              AND NOT EXISTS (
                SELECT 1 FROM product_ingredients pi
                INNER JOIN ingredients i ON i.id = pi.ingredient_id
                WHERE pi.product_id = p.id
                  AND (
                    lower(i.name) = ANY(${exclusions.map((item) => item.toLowerCase())}::text[])
                    OR lower(COALESCE(i.inci_name, '')) = ANY(${exclusions.map((item) => item.toLowerCase())}::text[])
                  )
              )
            ORDER BY e.embedding <=> ${vector}::vector
            LIMIT 40`;
          orderedIds = rows.map((row) => row.id);
        }
      } catch {
        // Keep chat usable when vector search is unavailable; use text catalog fallback.
      }
    }

    const terms = [
      ...new Set(
        `${profile.searchText} ${userMessage} ${profile.skinType ?? ''} ${profile.concerns.join(' ')}`
          .toLowerCase()
          .split(/[^\p{L}\p{N}]+/u)
          .filter((term) => term.length > 2),
      ),
    ].slice(0, 16);
    const textMatches = terms.length
      ? await this.prisma.product.findMany({
          where: {
            ...where,
            OR: terms.map((term) => ({
              OR: [
                { name: { contains: term, mode: 'insensitive' } },
                { shortDescription: { contains: term, mode: 'insensitive' } },
                { description: { contains: term, mode: 'insensitive' } },
                { cosmeticDetails: { is: { skinTypes: { has: term } } } },
                { cosmeticDetails: { is: { concerns: { has: term } } } },
                { cosmeticDetails: { is: { benefits: { has: term } } } },
                {
                  productIngredients: {
                    some: {
                      ingredient: {
                        name: { contains: term, mode: 'insensitive' },
                      },
                    },
                  },
                },
              ],
            })),
          },
          take: 40,
          orderBy: { updatedAt: 'desc' },
          select: { id: true },
        })
      : [];
    const ids = [
      ...new Set([...orderedIds, ...textMatches.map((row) => row.id)]),
    ].slice(0, 40);
    if (!ids.length)
      return { candidates: [], vectorSearchUsed: orderedIds.length > 0 };

    const products = await this.prisma.product.findMany({
      where: { ...where, id: { in: ids } },
      select: {
        id: true,
        name: true,
        shortDescription: true,
        description: true,
        brand: { select: { name: true } },
        price: true,
        salePrice: true,
        cosmeticDetails: true,
        productIngredients: {
          orderBy: { sortOrder: 'asc' },
          select: {
            ingredientRole: true,
            isKeyIngredient: true,
            evidenceStatus: true,
            ingredient: {
              select: {
                name: true,
                inciName: true,
                functions: true,
                allergen: true,
                safetyNotes: true,
              },
            },
          },
        },
        skinCompatibility: {
          select: {
            compatibility: true,
            notes: true,
            evidenceStatus: true,
            skinType: { select: { name: true } },
          },
        },
        concernCompatibility: {
          select: {
            compatibility: true,
            notes: true,
            evidenceStatus: true,
            concern: { select: { name: true } },
          },
        },
        contraindications: {
          select: { condition: true, note: true, evidenceStatus: true },
        },
      },
    });
    const productById = new Map(
      products.map((product) => [product.id, product]),
    );
    return {
      candidates: ids
        .map((id) => productById.get(id))
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
      vectorSearchUsed: orderedIds.length > 0,
    };
  }
}
