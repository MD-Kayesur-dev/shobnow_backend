import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JewelryCategory } from '../../../prisma/generated/client';

@Injectable()
export class GeminiAiService {
  constructor(private readonly config: ConfigService) {}

  get isConfigured(): boolean {
    return Boolean(this.config.get<string>('GEMINI_API_KEY'));
  }

  async embed(
    text: string,
    taskType: 'RETRIEVAL_QUERY' | 'RETRIEVAL_DOCUMENT',
  ) {
    const apiKey = this.config.get<string>('GEMINI_API_KEY');
    if (!apiKey) return null;
    const model = this.config.get<string>(
      'GEMINI_EMBEDDING_MODEL',
      'gemini-embedding-2',
    );
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:embedContent`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          taskType,
          output_dimensionality: 768,
          content: { parts: [{ text: text.slice(0, 8000) }] },
        }),
        signal: AbortSignal.timeout(20_000),
      },
    );
    if (!response.ok)
      throw new ServiceUnavailableException('Semantic search provider failed');
    const result = (await response.json()) as {
      embedding?: { values?: number[] };
    };
    const values = result.embedding?.values;
    return values?.length === 768 && values.every(Number.isFinite)
      ? values
      : null;
  }

  async generateCosmeticProfile(args: {
    message: string;
    age?: number;
    skinType?: string;
    history: Array<{ role: 'user' | 'model'; text: string }>;
    photo?: { bytes: Buffer; mimeType: string };
  }): Promise<{
    intent: 'PRODUCT_SEARCH' | 'GENERAL_CONVERSATION' | 'CLARIFICATION';
    searchText: string;
    skinType: string | null;
    concerns: string[];
    excludedIngredients: string[];
  }> {
    const model = this.config.get<string>(
      'GEMINI_CHAT_MODEL',
      'gemini-3.8-flash',
    );
    const parts: Array<Record<string, unknown>> = [
      {
        text: `Customer message: ${args.message || 'Please consider my uploaded photo.'}\nAge provided by customer: ${args.age ?? 'not provided'}\nSkin type provided by customer: ${args.skinType ?? 'not provided'}`,
      },
    ];
    if (args.photo) {
      parts.push({
        inline_data: {
          mime_type: args.photo.mimeType,
          data: args.photo.bytes.toString('base64'),
        },
      });
    }
    const system = [
      'Understand the latest message in the context of the recent conversation. Default to GENERAL_CONVERSATION when the customer shares a concern, asks what they can do generally, describes their skin, greets, thanks, or chats without explicitly asking for a product. Give practical general guidance in the conversation; do not mention stock, catalog availability, or external product verification in these cases.',
      "Classify as PRODUCT_SEARCH only when the customer explicitly asks for a product, asks what product/cosmetic they can use, asks whether Shop Now carries a product, or requests product suggestions/a list. A general question like 'what can I do about oily skin?' is not a product request. A concern by itself is never permission to search products. Continue an existing product search only when the immediately preceding assistant turn asked a focused question as part of that search.",
      'Use CLARIFICATION only when the meaning is genuinely unclear. When the customer shares a concern without asking for products, preserve the conversation and let the assistant acknowledge it and ask a natural follow-up instead of searching the catalog or Google.',
      'Extract product-search criteria only when intent is PRODUCT_SEARCH. Do not diagnose, prescribe, infer age, identity, ethnicity, or medical conditions from an image.',
      'A photo may support cautious observations of visible cosmetic concerns only; represent uncertainty and never invent allergies or ingredient exclusions.',
      'Use only allergies/exclusions explicitly stated in conversation. Normalize terms but do not add speculative exclusions.',
      'Return only JSON matching the requested schema. Use an empty string for an unknown skin type. searchText should be a concise English semantic-search phrase from explicit user needs and cautious visible observations.',
    ].join(' ');
    const schema = {
      type: 'OBJECT',
      properties: {
        intent: {
          type: 'STRING',
          enum: ['PRODUCT_SEARCH', 'GENERAL_CONVERSATION', 'CLARIFICATION'],
        },
        searchText: { type: 'STRING' },
        skinType: { type: 'STRING' },
        concerns: { type: 'ARRAY', items: { type: 'STRING' } },
        excludedIngredients: { type: 'ARRAY', items: { type: 'STRING' } },
      },
      required: [
        'intent',
        'searchText',
        'skinType',
        'concerns',
        'excludedIngredients',
      ],
    };
    const contents = [
      ...args.history.map((turn) => ({
        role: turn.role,
        parts: [{ text: turn.text }],
      })),
      { role: 'user', parts },
    ];
    return this.generateJson(model, system, contents, schema);
  }

  async transcribeSpeech(audio: Buffer, mimeType: string): Promise<string> {
    const model = this.config.get<string>(
      'GEMINI_CHAT_MODEL',
      'gemini-3.8-flash',
    );
    const result = await this.generateJson<{ transcript: string }>(
      model,
      [
        "Transcribe the customer's speech accurately and return only its transcript.",
        'Automatically detect the spoken language. If the speech is Bangla/Bengali, write the transcript in Bengali script. If it is English, write it in English using Latin letters.',
        'Do not translate, summarize, answer, add recommendations, or include labels. Keep product names as spoken.',
      ].join(' '),
      [
        {
          role: 'user',
          parts: [
            {
              text: 'Transcribe this audio in the original spoken language and script.',
            },
            {
              inline_data: {
                mime_type: mimeType,
                data: audio.toString('base64'),
              },
            },
          ],
        },
      ],
      {
        type: 'OBJECT',
        properties: { transcript: { type: 'STRING' } },
        required: ['transcript'],
      },
    );
    const transcript = result.transcript?.trim();
    if (!transcript)
      throw new BadRequestException(
        'No speech was detected. Please try recording again.',
      );
    return transcript.slice(0, 2000);
  }

  async searchExternalCosmetics(args: {
    message: string;
    profile: {
      searchText: string;
      skinType: string | null;
      concerns: string[];
      excludedIngredients: string[];
    };
  }): Promise<{
    reply: string;
    sources: Array<{ title: string; url: string }>;
  }> {
    const apiKey = this.config.get<string>('GEMINI_API_KEY');
    if (!apiKey)
      throw new ServiceUnavailableException(
        'Google product search requires GEMINI_API_KEY.',
      );
    const model = this.config.get<string>(
      'GEMINI_CHAT_MODEL',
      'gemini-3.8-flash',
    );
    const prompt = [
      'The customer explicitly asked for a product recommendation, and the Shop Now catalog did not contain a suitable match. Find at most one real cosmetics product. Respond conversationally: acknowledge the specific concern, explain briefly why this single product may be relevant using source-confirmed facts, and label it as an external option, not a Shop Now catalog product.',
      'Prefer a product available in Bangladesh and an official brand or reputable retailer page. Do not provide a product list. If no reliable match can be verified, say so and continue the conversation with one useful next step or question.',
      'Do not diagnose, promise treatment, invent ingredients, prices, availability, or benefits. Respect excluded ingredients. If reliable matching products cannot be verified, say so plainly.',
      this.replyLanguageInstruction(args.message),
      'Use a warm, respectful, natural tone without pretending to be a human or a medical professional. Give a useful next step, and ask at most one focused follow-up question when it would improve the recommendation. Include source citations supplied by Google Search.',
      `Customer message: ${args.message.slice(0, 2000)}`,
      `Search criteria: ${JSON.stringify(args.profile)}`,
    ].join('\n');
    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': apiKey,
          'Api-Revision': '2026-05-20',
        },
        body: JSON.stringify({
          model,
          input: prompt,
          tools: [{ type: 'google_search' }],
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );
    if (!response.ok)
      throw new ServiceUnavailableException(
        'Google product search is temporarily unavailable.',
      );
    const result = (await response.json()) as {
      output_text?: string;
      steps?: Array<{
        type?: string;
        content?: Array<{
          type?: string;
          text?: string;
          annotations?: Array<{ type?: string; url?: string; title?: string }>;
        }>;
      }>;
    };
    const outputSteps = (result.steps ?? []).filter(
      (step) => step.type === 'model_output',
    );
    const reply =
      outputSteps
        .flatMap((step) => step.content ?? [])
        .filter(
          (block) => block.type === 'text' && typeof block.text === 'string',
        )
        .map((block) => block.text!.trim())
        .filter(Boolean)
        .join('\n\n') ||
      result.output_text?.trim() ||
      '';
    const sources = outputSteps
      .flatMap((step) => step.content ?? [])
      .flatMap((block) => block.annotations ?? [])
      .filter(
        (annotation) =>
          annotation.type === 'url_citation' &&
          typeof annotation.url === 'string',
      )
      .map((annotation) => {
        try {
          const url = new URL(annotation.url!);
          return url.protocol === 'https:'
            ? {
                title: annotation.title?.slice(0, 160) || url.hostname,
                url: url.href,
              }
            : null;
        } catch {
          return null;
        }
      })
      .filter((source): source is { title: string; url: string } =>
        Boolean(source),
      )
      .filter(
        (source, index, all) =>
          all.findIndex((item) => item.url === source.url) === index,
      )
      .slice(0, 5);
    return { reply: reply.slice(0, 6000), sources };
  }

  async generateCosmeticReply(args: {
    message: string;
    age?: number;
    skinType?: string;
    profile: {
      searchText: string;
      skinType: string | null;
      concerns: string[];
      excludedIngredients: string[];
    };
    history: Array<{ role: 'user' | 'model'; text: string }>;
    candidates: unknown[];
    intent?: 'PRODUCT_SEARCH' | 'GENERAL_CONVERSATION' | 'CLARIFICATION';
    externalSearchUnavailable?: boolean;
  }): Promise<{ reply: string; productIds: string[] }> {
    const model = this.config.get<string>(
      'GEMINI_CHAT_MODEL',
      'gemini-3.8-flash',
    );
    const system = [
      'You are the Shop Now beauty assistant. You are an AI assistant; never claim or imply that you are a human, doctor, dermatologist, or licensed professional.',
      this.replyLanguageInstruction(args.message),
      'Use an evidence-informed, person-centred conversation style: listen for the actual need, briefly reflect the specific concern in your own words, acknowledge an apparent frustration or uncertainty without assuming feelings, and then give a clear, organized, practical response. Do not mechanically repeat the message, use canned empathy, or say only that you did not understand.',
      'For an unclear message, gently say which part needs clarification and ask one simple, specific question. For a greeting or ordinary conversation, respond naturally to it and invite the customer to share what they need. For unrelated requests, answer briefly if appropriate and explain how you can help with beauty and cosmetics.',
      'Use only the supplied active catalog candidates and their recorded facts. Never invent a product, ingredient, clinical claim, evidence, price, or benefit.',
      'Do not show, name, or recommend products unless detectedIntent is PRODUCT_SEARCH. If the customer only shares a concern or talks generally, keep talking with them naturally; acknowledge what they said and ask one useful follow-up question if needed. Do not turn every skincare concern into a product pitch.',
      'For a product request with suitable catalog matches, recommend at most ONE product. First acknowledge the concern, then explain why that one product may fit using exact recorded facts and name it clearly. Separate known facts from uncertainty. End with a helpful next step or at most one focused question. Never return a product list.',
      'For GENERAL_CONVERSATION or CLARIFICATION, do not mention catalog search or unavailable products. For PRODUCT_SEARCH with no candidates, do not pretend a match exists. If externalSearchUnavailable is true, explain gently that outside products could not be verified, offer a useful next step, and do not invent an external recommendation. Otherwise say the Shop Now catalog has no suitable verified match and ask one helpful follow-up question when useful.',
      'Honor explicit ingredient exclusions. Do not diagnose, prescribe, promise treatment, or imply guaranteed results. Explain uncertainty when ingredient, compatibility, or evidence data is missing or unverified. Do not pressure the customer to buy.',
      'Make the answer readable: usually 2-4 short sentences or small labeled points when there are several recommendations. Avoid abrupt one-line refusals, repetitive apologies, excessive enthusiasm, and generic filler.',
      'Return at most one product ID, and only when detectedIntent is PRODUCT_SEARCH and the supplied candidate facts support it. If no single product clearly fits, return an empty array. Return JSON only.',
    ].join(' ');
    const userPrompt = JSON.stringify({
      customerMessage:
        args.message || 'Please recommend cosmetics based on my photo.',
      customerAgeProvided: args.age ?? null,
      customerSkinTypeProvided: args.skinType ?? null,
      extractedCriteria: args.profile,
      detectedIntent: args.intent ?? 'PRODUCT_SEARCH',
      externalSearchUnavailable: args.externalSearchUnavailable ?? false,
      candidates: args.candidates,
      requiredOutput: {
        reply: 'string',
        productIds: ['zero or one candidate product UUID'],
      },
    });
    const contents = [
      ...args.history.map((turn) => ({
        role: turn.role,
        parts: [{ text: turn.text }],
      })),
      { role: 'user', parts: [{ text: userPrompt }] },
    ];
    return this.generateJson(model, system, contents, {
      type: 'OBJECT',
      properties: {
        reply: { type: 'STRING' },
        productIds: { type: 'ARRAY', items: { type: 'STRING' }, maxItems: 1 },
      },
      required: ['reply', 'productIds'],
    });
  }

  async matchReplyLanguage(message: string, reply: string): Promise<string> {
    const languageInstruction = this.replyLanguageInstruction(message);
    const isBengaliScript = /[\u0980-\u09FF]/.test(message);
    const replyHasBengaliScript = /[\u0980-\u09FF]/.test(reply);
    if (!isBengaliScript || replyHasBengaliScript) return reply;

    const model = this.config.get<string>(
      'GEMINI_CHAT_MODEL',
      'gemini-3.8-flash',
    );
    try {
      const translated = await this.generateJson<{ reply: string }>(
        model,
        [
          'Rewrite the assistant reply in the language and writing system requested below.',
          languageInstruction,
          'This is a faithful translation only. Preserve the meaning, uncertainty, product and brand names, phone numbers, and any factual limits. Do not add claims, products, or advice. Return JSON only.',
        ].join(' '),
        [
          {
            role: 'user',
            parts: [{ text: JSON.stringify({ reply }) }],
          },
        ],
        {
          type: 'OBJECT',
          properties: { reply: { type: 'STRING' } },
          required: ['reply'],
        },
      );
      if (
        translated.reply?.trim() &&
        /[\u0980-\u09FF]/.test(translated.reply)
      ) {
        return translated.reply.trim();
      }
    } catch {
      // Use a Bengali fallback below if translation is temporarily unavailable.
    }

    return 'আপনার প্রশ্নের উত্তরটি বাংলায় তৈরি করতে সাময়িক সমস্যা হচ্ছে। অনুগ্রহ করে একটু পরে আবার চেষ্টা করুন।';
  }

  private replyLanguageInstruction(message: string): string {
    if (/[\u0980-\u09FF]/.test(message)) {
      return 'The latest customer message contains Bengali script. Reply entirely in natural Bengali using Bengali script. Do not use Banglish or transliterate Bengali into Latin letters; keep proper product and brand names as written.';
    }
    if (
      /(?:^|\b)(ami|amar|amake|tumi|apni|eta|ata|ki|kothay|kivabe|kemon|chai|lagbe|hobe|korbo|koro|korchi|dorkar|ache|nai|hoy|bhalo|sundor|dekhte|dite|dao|den|bolun)(?:\b|$)/i.test(
        message,
      )
    ) {
      return 'The latest customer message is Banglish. Reply in natural Banglish using Latin letters, not Bengali script and not English-only.';
    }
    return 'The latest customer message is English or another language not requested explicitly. Reply in clear English. Do not switch to Spanish.';
  }

  private async generateJson<T>(
    model: string,
    system: string,
    contents: unknown[],
    responseJsonSchema: unknown,
  ): Promise<T> {
    const apiKey = this.config.get<string>('GEMINI_API_KEY');
    if (!apiKey)
      throw new ServiceUnavailableException(
        'Cosmetics AI chat requires GEMINI_API_KEY',
      );
    const requestBody = JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents,
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema,
        temperature: 0.35,
      },
    });
    const fallbackModel = this.config
      .get<string>('GEMINI_CHAT_FALLBACK_MODEL')
      ?.trim();
    const models = [
      model,
      ...(fallbackModel && fallbackModel !== model ? [fallbackModel] : []),
    ];
    let response: Response | undefined;
    let transportFailure = false;

    for (const [modelIndex, selectedModel] of models.entries()) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(selectedModel)}:generateContent`,
            {
              method: 'POST',
              headers: {
                'content-type': 'application/json',
                'x-goog-api-key': apiKey,
              },
              body: requestBody,
              signal: AbortSignal.timeout(25_000),
            },
          );
          transportFailure = false;
        } catch {
          // Timeouts/network failures also trigger the configured fallback. Never log request data or credentials.
          response = undefined;
          transportFailure = true;
          break;
        }
        if (response.ok) break;

        const transientFailure =
          response.status === 429 || response.status >= 500;
        if (!transientFailure || attempt > 0) break;
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
      if (response?.ok) break;
      if (
        !transportFailure &&
        response &&
        response.status !== 429 &&
        response.status < 500
      )
        break;
    }

    if (!response?.ok) {
      const status = response?.status;
      if (
        transportFailure ||
        status === 429 ||
        (status !== undefined && status >= 500)
      ) {
        throw new ServiceUnavailableException(
          'Cosmetics AI is temporarily busy. Please try again shortly.',
        );
      }
      throw new ServiceUnavailableException(
        `Cosmetics AI provider returned HTTP ${status ?? 'unavailable'}`,
      );
    }
    const result = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = result.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? '')
      .join('')
      .trim();
    if (!text)
      throw new ServiceUnavailableException(
        'Cosmetics AI provider returned an empty response',
      );
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new ServiceUnavailableException(
        'Cosmetics AI provider returned an invalid response',
      );
    }
  }

  async generateTryOnImage(args: {
    userImage: Buffer;
    userMimeType: string;
    jewelryImage: Buffer;
    jewelryMimeType: string;
    jewelryName: string;
    outfitMode: 'PRESERVE_OUTFIT' | 'STYLE_OUTFIT';
  }): Promise<{ bytes: Buffer; mimeType: string }> {
    const apiKey = this.config.get<string>('GEMINI_API_KEY');
    const allowPrivateProcessing =
      this.config.get<string>('AI_PRIVATE_PROCESSING_CONFIRMED') === 'true';
    if (!apiKey || !allowPrivateProcessing) {
      throw new ServiceUnavailableException(
        'Jewelry try-on requires a Gemini API key and explicit private-processing configuration.',
      );
    }

    const model = this.config.get<string>(
      'GEMINI_IMAGE_MODEL',
      'gemini-3.1-flash-image',
    );
    const outfitInstruction =
      args.outfitMode === 'STYLE_OUTFIT'
        ? 'You may improve or change only the clothing to a tasteful, elegant outfit that suits this jewelry. Keep the pose, body proportions, skin tone, hair, background, and lighting consistent.'
        : 'Keep the exact clothing, colors, pattern, pose, body proportions, background, and lighting from the user photo.';
    const prompt = [
      'Edit the supplied user photo into a realistic jewelry try-on preview using the second image only as the jewelry product reference.',
      `The only jewelry to add is ${args.jewelryName}; place it on the correct visible body area, naturally and proportionally.`,
      'Preserve the jewelry design, metal color, stone placement, silhouette, and visible details as closely as possible. Do not invent or substitute a different design.',
      'The person in the first image is the same person in the output. Preserve their face and identity: do not alter face shape, eyes, nose, mouth, expression, skin tone, age appearance, or hairstyle. Do not beautify, retouch, or regenerate the face.',
      outfitInstruction,
      'Do not add text, logos, extra jewelry, people, or accessories.',
      'This is a visual preview only; do not claim exact fit or product authenticity.',
    ].join(' ');
    const input = [
      { type: 'text', text: prompt },
      {
        type: 'image',
        data: args.userImage.toString('base64'),
        mime_type: args.userMimeType,
      },
      {
        type: 'image',
        data: args.jewelryImage.toString('base64'),
        mime_type: args.jewelryMimeType,
      },
    ];
    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': apiKey,
          'Api-Revision': '2026-05-20',
        },
        body: JSON.stringify({
          model,
          input,
          response_format: {
            type: 'image',
            mime_type: 'image/jpeg',
            aspect_ratio: '1:1',
            image_size: '4K',
          },
        }),
        signal: AbortSignal.timeout(120_000),
      },
    );
    if (!response.ok) {
      // Never include provider response text; it can contain user content or request data.
      throw new ServiceUnavailableException(
        `Jewelry try-on provider returned HTTP ${response.status}`,
      );
    }
    const result = (await response.json()) as {
      output_image?: { data?: string; mime_type?: string };
    };
    const base64 = result.output_image?.data;
    if (!base64) throw new Error('Image provider returned no generated image');
    const bytes = Buffer.from(base64, 'base64');
    if (bytes.length < 100 || bytes.length > 15 * 1024 * 1024) {
      throw new Error('Image provider returned an invalid image payload');
    }
    return { bytes, mimeType: result.output_image?.mime_type || 'image/jpeg' };
  }

  async inspectJewelryTargetArea(args: {
    photo: Buffer;
    mimeType: string;
    category: JewelryCategory;
  }): Promise<'VISIBLE' | 'NOT_VISIBLE' | 'UNCERTAIN'> {
    const model = this.config.get<string>(
      'GEMINI_CHAT_MODEL',
      'gemini-3.8-flash',
    );
    const result = await this.generateJson<{
      targetVisibility: 'VISIBLE' | 'NOT_VISIBLE' | 'UNCERTAIN';
    }>(
      model,
      [
        'Inspect this photo only to decide whether the body area needed for placing a jewelry item is clearly visible.',
        'Do not identify the person or infer age, gender, ethnicity, health, attractiveness, or any personal trait. Do not describe the face.',
        'Required target areas: RING=finger/hand; NECKLACE or PENDANT=neck/upper chest; EARRING=ear; BRACELET or WATCH=wrist; ANKLET=ankle/foot; BROOCH=upper chest/clothing. For OTHER, decide only if a usable placement area is clearly visible.',
        'Return VISIBLE only if the required target area is clearly present and large enough for a realistic preview. Return NOT_VISIBLE if it is clearly outside the frame or obscured. Return UNCERTAIN if the image is unclear, cropped, or too low quality. Return JSON only.',
      ].join(' '),
      [
        {
          role: 'user',
          parts: [
            {
              text: `Jewelry category: ${args.category}. Check only whether its placement area is visible.`,
            },
            {
              inline_data: {
                mime_type: args.mimeType,
                data: args.photo.toString('base64'),
              },
            },
          ],
        },
      ],
      {
        type: 'OBJECT',
        properties: {
          targetVisibility: {
            type: 'STRING',
            enum: ['VISIBLE', 'NOT_VISIBLE', 'UNCERTAIN'],
          },
        },
        required: ['targetVisibility'],
      },
    );
    return result.targetVisibility;
  }
}
