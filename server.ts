import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MEDIA_DIR = path.resolve(__dirname, '.brandpilot-media');
fs.mkdirSync(MEDIA_DIR, { recursive: true });

const BRAND_REF_FILES = [
  {
    file: path.resolve(
      __dirname,
      'public/assets/aistudio/Gemini_Generated_Image_a3tfyqa3tfyqa3tf_f912190e.jpg'
    ),
    mimeType: 'image/jpeg',
  },
  {
    file: path.resolve(__dirname, 'public/assets/aistudio/rfeadd_6a697f27.jpg'),
    mimeType: 'image/jpeg',
  },
];

const ALLOWED_IMAGE_MODELS = new Set([
  'google/gemini-nano-banana-2.1',
  'google/gemini-3.1-flash-lite-image',
  'google/gemini-3.1-flash-image',
  'google/gemini-3-pro-image',
  'google/gemini-2.5-flash-image',
  'openai/gpt-5-image',
  'openai/gpt-5-image-mini',
  'openai/gpt-5.4-image-2',
  'gemini-nano-banana-2.1',
  'gemini-3.1-flash-lite-image',
  'gemini-3-pro-image',
]);

const ALLOWED_IMAGE_RATIOS = new Set(['1:1', '3:4', '4:3', '9:16', '16:9']);
const ALLOWED_IMAGE_SIZES = new Set(['1K', '2K']);
const ALLOWED_VIDEO_MODELS = new Set([
  'google/gemini-omni-1.2-flash',
  'google/veo-3.1-fast',
  'x-ai/grok-imagine-video-1.5-lite',
  'alibaba/wan-3.0-prime',
  'bytedance/seedance-2.5-flash',
  'gemini-omni-1.2-flash',
]);
const ALLOWED_VIDEO_RATIOS = new Set(['9:16', '16:9']);
const ALLOWED_VIDEO_DURATIONS = new Set(['5s', '8s', '10s']);
const ALLOWED_VIDEO_RESOLUTIONS = new Set(['720p', '1080p']);

interface StoredMediaAsset {
  id: string;
  kind: 'image' | 'video';
  url: string;
  mimeType: string;
  modelUsed: string;
  aspectRatio: string;
  duration?: string;
  resolution?: string;
  prompt: string;
  createdAt: string;
}

interface MediaJob {
  id: string;
  status: 'running' | 'completed' | 'failed';
  asset?: StoredMediaAsset;
  error?: string;
  createdAt: number;
}

const mediaJobs = new Map<string, MediaJob>();

const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';
const OPENROUTER_VIDEOS_URL = 'https://openrouter.ai/api/v1/videos';

interface CachedModel {
  id: string;
  name: string;
  contextLength: number;
  promptPricePerMillion: number | null;
  completionPricePerMillion: number | null;
}

let cachedModels: CachedModel[] = [];
let modelsCachedAt = 0;
const MODELS_CACHE_TTL_MS = 10 * 60 * 1000;

const app = express();
app.use(express.json({ limit: '10mb' }));

function getOpenRouterKey(): string {
  return (process.env.OPENROUTER_API_KEY || '').trim();
}

function getGeminiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim();
}

function createGeminiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: getGeminiKey(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function loadBrandReferenceImages(): Array<{ data: string; mimeType: string }> {
  const refs: Array<{ data: string; mimeType: string }> = [];
  for (const ref of BRAND_REF_FILES) {
    try {
      if (fs.existsSync(ref.file)) {
        const bytes = fs.readFileSync(ref.file);
        refs.push({ data: bytes.toString('base64'), mimeType: ref.mimeType });
      }
    } catch {
      // Ignore unreadable reference asset
    }
  }
  return refs;
}

function extForMime(mimeType: string): string {
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'jpg';
  if (mimeType.includes('webp')) return 'webp';
  if (mimeType.includes('mp4')) return 'mp4';
  if (mimeType.includes('webm')) return 'webm';
  return 'png';
}

function formatGeminiError(err: unknown, context: string): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(raw)) {
    return {
      status: 403,
      message: `${context}: Gemini API key is invalid or lacks permission for this model. Verify your billing-enabled GEMINI_API_KEY in Settings → Secrets.`,
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message: `${context}: Gemini API quota exceeded. Check billing and quota for your GEMINI_API_KEY in Settings → Secrets.`,
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 404,
      message: `${context}: Requested Gemini media model is unavailable (${raw}).`,
    };
  }
  return {
    status: 500,
    message: `${context}: ${raw}`,
  };
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasOpenRouterSecret: Boolean(getOpenRouterKey()),
    hasGeminiKey: Boolean(getGeminiKey()),
  });
});

app.get('/api/openrouter/models', async (_req, res) => {
  try {
    const now = Date.now();
    if (cachedModels.length > 0 && now - modelsCachedAt < MODELS_CACHE_TTL_MS) {
      res.json({ ok: true, models: cachedModels });
      return;
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const key = getOpenRouterKey();
    if (key) {
      headers.Authorization = `Bearer ${key}`;
    }

    const upstream = await fetch(OPENROUTER_MODELS_URL, { headers });
    if (!upstream.ok) {
      res.status(upstream.status).json({
        ok: false,
        error: `Failed to fetch OpenRouter models (HTTP ${upstream.status}).`,
      });
      return;
    }

    const payload = (await upstream.json()) as {
      data?: Array<{
        id?: string;
        name?: string;
        context_length?: number;
        architecture?: {
          modality?: string;
          output_modalities?: string[];
        };
        pricing?: { prompt?: string; completion?: string };
      }>;
    };

    const list: CachedModel[] = (payload.data ?? [])
      .filter((m): m is Required<Pick<typeof m, 'id'>> & typeof m => {
        if (!m.id) return false;
        // Exclude async batch-only endpoints and pure image/audio/embedding endpoints
        if (m.id.includes(':batch')) return false;
        const outputs = m.architecture?.output_modalities;
        if (Array.isArray(outputs) && outputs.length > 0 && !outputs.includes('text')) {
          return false;
        }
        if (/(?:^|[-/])(image|audio|tts|whisper|embedding)(?:$|[-:])/i.test(m.id)) {
          return false;
        }
        return true;
      })
      .map((m) => {
        const promptRaw = Number(m.pricing?.prompt);
        const completionRaw = Number(m.pricing?.completion);
        return {
          id: m.id,
          name: m.name || m.id,
          contextLength: Number(m.context_length) || 0,
          promptPricePerMillion:
            Number.isFinite(promptRaw) && promptRaw >= 0
              ? Number((promptRaw * 1_000_000).toFixed(2))
              : null,
          completionPricePerMillion:
            Number.isFinite(completionRaw) && completionRaw >= 0
              ? Number((completionRaw * 1_000_000).toFixed(2))
              : null,
        };
      })
      .sort((a, b) => a.id.localeCompare(b.id));

    cachedModels = list;
    modelsCachedAt = now;
    res.json({ ok: true, models: list });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Could not load OpenRouter model catalog.';
    res.status(502).json({ ok: false, error: message });
  }
});

const RETIRED_SERVER_MODELS: Record<string, string> = {
  'anthropic/claude-sonnet-4': 'anthropic/claude-sonnet-4.5',
  'anthropic/claude-3.7-sonnet': 'anthropic/claude-sonnet-4.5',
  'anthropic/claude-3.5-sonnet': 'anthropic/claude-sonnet-4.5',
  'anthropic/claude-3.5-haiku': 'anthropic/claude-haiku-4.5',
  'google/gemini-2.0-flash-001': 'google/gemini-2.5-flash',
};

app.post('/api/openrouter/chat', async (req, res) => {
  try {
    const apiKey = getOpenRouterKey();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        error:
          'OPENROUTER_API_KEY secret is not configured. Add OPENROUTER_API_KEY in Settings → Secrets to run AI calls through OpenRouter.',
      });
      return;
    }

    const { action, model, systemPrompt, userPrompt, expectJson } = req.body ?? {};
    if (!userPrompt || typeof userPrompt !== 'string') {
      res.status(400).json({ ok: false, error: 'Missing userPrompt.' });
      return;
    }

    const rawModel =
      typeof model === 'string' && model.trim()
        ? model.trim()
        : action === 'pipeline_hooks'
        ? 'google/gemini-2.5-flash'
        : 'anthropic/claude-sonnet-4.5';
    const selectedModel = RETIRED_SERVER_MODELS[rawModel] ?? rawModel;

    const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
    if (typeof systemPrompt === 'string' && systemPrompt.trim()) {
      messages.push({ role: 'system', content: systemPrompt });
    }
    messages.push({ role: 'user', content: userPrompt });

    const baseRequestBody: Record<string, unknown> = {
      model: selectedModel,
      messages,
      temperature: action === 'pipeline_critic' ? 0.2 : 0.7,
    };

    const requestBody: Record<string, unknown> = expectJson
      ? { ...baseRequestBody, response_format: { type: 'json_object' } }
      : baseRequestBody;

    const referer = process.env.APP_URL || 'https://brandpilot.app';
    const sendToOpenRouter = (body: Record<string, unknown>) =>
      fetch(OPENROUTER_CHAT_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': referer,
          'X-Title': 'BrandPilot',
        },
        body: JSON.stringify(body),
      });

    let upstream = await sendToOpenRouter(requestBody);
    let rawText = await upstream.text();

    // Some OpenRouter models don't support response_format: { type: 'json_object' };
    // retry cleanly without it when OpenRouter rejects the parameter with HTTP 400.
    if (
      !upstream.ok &&
      upstream.status === 400 &&
      expectJson &&
      /response_format|json_object|structured/i.test(rawText)
    ) {
      upstream = await sendToOpenRouter(baseRequestBody);
      rawText = await upstream.text();
    }

    if (!upstream.ok) {
      let detail = rawText;
      try {
        const parsed = JSON.parse(rawText);
        detail = parsed?.error?.message || parsed?.message || rawText;
      } catch {
        // Keep rawText
      }

      let friendly = `OpenRouter HTTP ${upstream.status}: ${detail}`;
      if (upstream.status === 401) {
        friendly =
          'OpenRouter 401 Unauthorized: Check your OPENROUTER_API_KEY in Settings → Secrets.';
      } else if (upstream.status === 402) {
        friendly =
          'OpenRouter 402 Payment Required: Insufficient OpenRouter credits for this model.';
      } else if (upstream.status === 404) {
        friendly = `OpenRouter 404 Model Not Found: "${selectedModel}" is unavailable. Pick another model in Settings.`;
      } else if (upstream.status === 429) {
        friendly =
          'OpenRouter 429 Rate Limit: Too many requests or provider rate limit reached.';
      }

      res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
        ok: false,
        error: friendly,
      });
      return;
    }

    let data: {
      model?: string;
      choices?: Array<{ message?: { content?: string } }>;
    };
    try {
      data = JSON.parse(rawText);
    } catch {
      res.status(502).json({
        ok: false,
        error: 'OpenRouter returned a non-JSON response.',
      });
      return;
    }

    const content = data?.choices?.[0]?.message?.content ?? '';
    if (!content.trim()) {
      res.status(502).json({
        ok: false,
        error: `OpenRouter model "${selectedModel}" returned an empty response.`,
      });
      return;
    }

    res.json({
      ok: true,
      content,
      modelUsed: data.model || selectedModel,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : 'Unexpected server error contacting OpenRouter.';
    res.status(500).json({ ok: false, error: message });
  }
});

// ==================================================
// AD CREATIVE MEDIA ROUTES (GEMINI IMAGE & VIDEO)
// ==================================================

app.get('/api/media/asset/:filename', (req, res) => {
  const filename = path.basename(req.params.filename || '');
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ ok: false, error: 'Invalid asset filename.' });
    return;
  }
  const filePath = path.join(MEDIA_DIR, filename);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ ok: false, error: 'Media asset not found.' });
    return;
  }
  if (req.query.download === '1') {
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  }
  res.sendFile(filePath);
});

function extractBase64FromDataUrl(dataUrl: string): { base64: string; mimeType: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/s);
  if (!match) return null;
  return { mimeType: match[1].trim(), base64: match[2].trim() };
}

async function generateImageViaOpenRouter(params: {
  model: string;
  prompt: string;
  aspectRatio: string;
  imageSize: string;
  refs: Array<{ data: string; mimeType: string }>;
}): Promise<{ base64: string; mimeType: string; modelUsed: string }> {
  const apiKey = getOpenRouterKey();
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not configured.');
  }

  const openRouterModel = params.model.includes('/')
    ? params.model
    : `google/${params.model}`;
  const referer = process.env.APP_URL || 'https://brandpilot.app';

  type OpenRouterImageAttempt = {
    modalities: string[];
    includeRefs: boolean;
    promptText: string;
  };

  const isOpenAiImage = openRouterModel.startsWith('openai/');
  const attempts: OpenRouterImageAttempt[] = isOpenAiImage
    ? [
        {
          modalities: ['image', 'text'],
          includeRefs: params.refs.length > 0,
          promptText: `Generate the finished commercial ad image directly (do not reply with text only). ${params.prompt}`,
        },
        {
          modalities: ['image'],
          includeRefs: false,
          promptText: `Generate a finished commercial social media advertisement image directly. ${params.prompt}`,
        },
      ]
    : [
        {
          modalities: ['image', 'text'],
          includeRefs: params.refs.length > 0,
          promptText: params.prompt,
        },
        {
          modalities: ['image'],
          includeRefs: params.refs.length > 0,
          promptText: `Generate the finished ad image directly. ${params.prompt}`,
        },
      ];

  let lastReason = `OpenRouter model "${openRouterModel}" responded without an image attachment.`;

  for (const attempt of attempts) {
    const contentParts: Array<
      | { type: 'image_url'; image_url: { url: string } }
      | { type: 'text'; text: string }
    > = [];

    if (attempt.includeRefs) {
      for (const ref of params.refs) {
        contentParts.push({
          type: 'image_url',
          image_url: { url: `data:${ref.mimeType};base64,${ref.data}` },
        });
      }
    }
    contentParts.push({ type: 'text', text: attempt.promptText });

    const body: Record<string, unknown> = {
      model: openRouterModel,
      messages: [
        {
          role: 'system',
          content:
            'You are a commercial advertising image generator. Always produce and return the requested image directly. Never refuse with a text-only description.',
        },
        { role: 'user', content: contentParts },
      ],
      modalities: attempt.modalities,
    };

    if (openRouterModel.startsWith('google/')) {
      const imgCfg: Record<string, string> = { aspect_ratio: params.aspectRatio };
      if (
        openRouterModel === 'google/gemini-nano-banana-2.1' ||
        openRouterModel === 'google/gemini-3-pro-image'
      ) {
        imgCfg.image_size = params.imageSize;
      }
      body.image_config = imgCfg;
    }

    const upstream = await fetch(OPENROUTER_CHAT_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': referer,
        'X-Title': 'BrandPilot',
      },
      body: JSON.stringify(body),
    });

    const rawText = await upstream.text();
    if (!upstream.ok) {
      let detail = rawText;
      try {
        const parsed = JSON.parse(rawText);
        detail = parsed?.error?.message || parsed?.message || rawText;
      } catch {
        // keep raw
      }
      lastReason = `OpenRouter image error (HTTP ${upstream.status}): ${detail}`;
      // On 400 (e.g. modalities: ['image'] rejected), try next attempt; otherwise abort immediately
      if (upstream.status === 400) continue;
      throw new Error(lastReason);
    }

    const payload = JSON.parse(rawText) as {
      model?: string;
      choices?: Array<{
        message?: {
          content?:
            | string
            | Array<{
                type?: string;
                image_url?: { url?: string };
                image?: { url?: string; b64_json?: string; data?: string };
                url?: string;
                b64_json?: string;
                data?: string;
                mime_type?: string;
              }>;
          images?: Array<{
            image_url?: { url?: string };
            url?: string;
            b64_json?: string;
            data?: string;
            mime_type?: string;
          }>;
        };
      }>;
    };

    const msg = payload.choices?.[0]?.message;
    const candidateUrls: string[] = [];
    const inlineBase64s: Array<{ base64: string; mimeType: string }> = [];

    if (Array.isArray(msg?.images)) {
      for (const img of msg.images) {
        if (img?.image_url?.url) candidateUrls.push(img.image_url.url);
        else if (img?.url) candidateUrls.push(img.url);
        else if (img?.b64_json) {
          inlineBase64s.push({ base64: img.b64_json, mimeType: img.mime_type || 'image/png' });
        } else if (img?.data) {
          inlineBase64s.push({ base64: img.data, mimeType: img.mime_type || 'image/png' });
        }
      }
    }
    if (Array.isArray(msg?.content)) {
      for (const part of msg.content) {
        if (part?.image_url?.url) candidateUrls.push(part.image_url.url);
        else if (part?.image?.url) candidateUrls.push(part.image.url);
        else if (part?.url) candidateUrls.push(part.url);
        else if (part?.b64_json) {
          inlineBase64s.push({ base64: part.b64_json, mimeType: part.mime_type || 'image/png' });
        } else if (part?.image?.b64_json) {
          inlineBase64s.push({
            base64: part.image.b64_json,
            mimeType: part.mime_type || 'image/png',
          });
        } else if (part?.data) {
          inlineBase64s.push({ base64: part.data, mimeType: part.mime_type || 'image/png' });
        }
      }
    } else if (typeof msg?.content === 'string') {
      const dataMatch = msg.content.match(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/);
      if (dataMatch) candidateUrls.push(dataMatch[0]);
      const mdImgMatch = msg.content.match(/!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/);
      if (mdImgMatch?.[1]) candidateUrls.push(mdImgMatch[1]);
    }

    if (inlineBase64s.length > 0) {
      return {
        base64: inlineBase64s[0].base64,
        mimeType: inlineBase64s[0].mimeType,
        modelUsed: payload.model || openRouterModel,
      };
    }

    for (const url of candidateUrls) {
      if (url.startsWith('data:')) {
        const parsed = extractBase64FromDataUrl(url);
        if (parsed) {
          return {
            base64: parsed.base64,
            mimeType: parsed.mimeType,
            modelUsed: payload.model || openRouterModel,
          };
        }
      } else if (/^https?:\/\//i.test(url)) {
        const imgRes = await fetch(url);
        if (imgRes.ok) {
          const mimeType = imgRes.headers.get('content-type') || 'image/png';
          const buf = Buffer.from(await imgRes.arrayBuffer());
          return {
            base64: buf.toString('base64'),
            mimeType,
            modelUsed: payload.model || openRouterModel,
          };
        }
      }
    }

    const textPreview =
      typeof msg?.content === 'string' && msg.content.trim()
        ? ` Model text: "${msg.content.trim().slice(0, 140)}"`
        : '';
    lastReason = `OpenRouter model "${openRouterModel}" responded without an image attachment.${textPreview}`;
  }

  throw new Error(lastReason);
}

async function generateImageViaGemini(params: {
  model: string;
  prompt: string;
  aspectRatio: string;
  imageSize: string;
  refs: Array<{ data: string; mimeType: string }>;
}): Promise<{ base64: string; mimeType: string; modelUsed: string }> {
  const geminiModel = params.model.includes('/')
    ? params.model.split('/').pop() || 'gemini-nano-banana-2.1'
    : params.model;

  const parts: Array<
    | { inlineData: { data: string; mimeType: string } }
    | { text: string }
  > = [];

  for (const ref of params.refs) {
    parts.push({ inlineData: { data: ref.data, mimeType: ref.mimeType } });
  }
  parts.push({ text: params.prompt });

  const imageConfig: Record<string, string> = {
    aspectRatio: params.aspectRatio,
  };
  if (
    geminiModel === 'gemini-nano-banana-2.1' ||
    geminiModel === 'gemini-3-pro-image'
  ) {
    imageConfig.imageSize = params.imageSize;
  }

  const ai = createGeminiClient();
  const response = await ai.models.generateContent({
    model: geminiModel,
    contents: { parts },
    config: { imageConfig },
  });

  for (const part of response.candidates?.[0]?.content?.parts ?? []) {
    if (part.inlineData?.data) {
      return {
        base64: part.inlineData.data,
        mimeType: part.inlineData.mimeType || 'image/png',
        modelUsed: geminiModel,
      };
    }
  }

  throw new Error(
    'The image model returned text without an image. Adjust the creative direction and try again.'
  );
}

app.post('/api/media/image', async (req, res) => {
  try {
    const hasOpenRouter = Boolean(getOpenRouterKey());
    const hasGemini = Boolean(getGeminiKey());
    if (!hasOpenRouter && !hasGemini) {
      res.status(503).json({
        ok: false,
        error:
          'Neither OPENROUTER_API_KEY nor GEMINI_API_KEY is configured in Settings → Secrets.',
      });
      return;
    }

    const { prompt, model, aspectRatio, imageSize, includeBrandAssets } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ ok: false, error: 'Missing ad image prompt.' });
      return;
    }

    const selectedModel =
      typeof model === 'string' && ALLOWED_IMAGE_MODELS.has(model.trim())
        ? model.trim()
        : hasOpenRouter
        ? 'google/gemini-nano-banana-2.1'
        : 'gemini-nano-banana-2.1';
    const safeRatio =
      typeof aspectRatio === 'string' && ALLOWED_IMAGE_RATIOS.has(aspectRatio)
        ? aspectRatio
        : '1:1';
    const safeSize =
      typeof imageSize === 'string' && ALLOWED_IMAGE_SIZES.has(imageSize)
        ? imageSize
        : '1K';
    const refs = includeBrandAssets !== false ? loadBrandReferenceImages() : [];

    let generated: { base64: string; mimeType: string; modelUsed: string };

    // Prefer OpenRouter when OPENROUTER_API_KEY is configured (matches user's funded OpenRouter secret)
    const runOpenRouterWithFallback = async () => {
      try {
        return await generateImageViaOpenRouter({
          model: selectedModel,
          prompt: prompt.trim(),
          aspectRatio: safeRatio,
          imageSize: safeSize,
          refs,
        });
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        const fallbackModel = 'google/gemini-nano-banana-2.1';
        if (
          selectedModel !== fallbackModel &&
          /without an image attachment|404|unavailable/i.test(msg)
        ) {
          return await generateImageViaOpenRouter({
            model: fallbackModel,
            prompt: prompt.trim(),
            aspectRatio: safeRatio,
            imageSize: safeSize,
            refs,
          });
        }
        throw primaryErr;
      }
    };

    if (hasOpenRouter && (selectedModel.includes('/') || !hasGemini)) {
      generated = await runOpenRouterWithFallback();
    } else if (hasOpenRouter) {
      // Try OpenRouter first for unified billing reliability, falling back to direct Gemini if needed
      try {
        generated = await runOpenRouterWithFallback();
      } catch (orErr) {
        if (hasGemini) {
          generated = await generateImageViaGemini({
            model: selectedModel,
            prompt: prompt.trim(),
            aspectRatio: safeRatio,
            imageSize: safeSize,
            refs,
          });
        } else {
          throw orErr;
        }
      }
    } else {
      generated = await generateImageViaGemini({
        model: selectedModel,
        prompt: prompt.trim(),
        aspectRatio: safeRatio,
        imageSize: safeSize,
        refs,
      });
    }

    const id = `ad-img-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const filename = `${id}.${extForMime(generated.mimeType)}`;
    const filePath = path.join(MEDIA_DIR, filename);
    fs.writeFileSync(filePath, Buffer.from(generated.base64, 'base64'));

    const asset: StoredMediaAsset = {
      id: filename,
      kind: 'image',
      url: `/api/media/asset/${filename}`,
      mimeType: generated.mimeType,
      modelUsed: generated.modelUsed,
      aspectRatio: safeRatio,
      resolution: safeSize,
      prompt: prompt.trim(),
      createdAt: new Date().toISOString(),
    };

    res.json({ ok: true, asset });
  } catch (err: unknown) {
    const formatted = formatGeminiError(err, 'Ad image generation failed');
    res.status(formatted.status).json({ ok: false, error: formatted.message });
  }
});

function normalizeOpenRouterVideoParams(
  model: string,
  duration: '5s' | '8s' | '10s',
  resolution: '720p' | '1080p'
): { openRouterModel: string; durationSeconds: number; resolution: string } {
  const openRouterModel = model.includes('/') ? model : `google/${model}`;
  let durationSeconds = parseInt(duration, 10) || 5;
  let safeRes: string = resolution;

  if (openRouterModel === 'google/veo-3.1-fast') {
    durationSeconds = durationSeconds <= 5 ? 6 : 8;
  } else if (openRouterModel === 'bytedance/seedance-2.5-flash') {
    safeRes = '720p';
  }

  return { openRouterModel, durationSeconds, resolution: safeRes };
}

async function generateVideoViaOpenRouter(params: {
  model: string;
  prompt: string;
  aspectRatio: '9:16' | '16:9';
  duration: '5s' | '8s' | '10s';
  resolution: '720p' | '1080p';
  firstFrame?: { data: string; mimeType: string };
}): Promise<{ buffer: Buffer; mimeType: string; modelUsed: string }> {
  const apiKey = getOpenRouterKey();
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not configured.');
  }

  const { openRouterModel, durationSeconds, resolution } =
    normalizeOpenRouterVideoParams(params.model, params.duration, params.resolution);

  const referer = process.env.APP_URL || 'https://brandpilot.app';
  const commonHeaders: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'HTTP-Referer': referer,
    'X-Title': 'BrandPilot',
  };

  const baseBody: Record<string, unknown> = {
    model: openRouterModel,
    prompt: params.prompt,
    aspect_ratio: params.aspectRatio,
    duration: durationSeconds,
    resolution,
    generate_audio: true,
  };

  const requestWithFrame: Record<string, unknown> = params.firstFrame
    ? {
        ...baseBody,
        frame_images: [
          {
            type: 'image_url',
            image_url: {
              url: `data:${params.firstFrame.mimeType};base64,${params.firstFrame.data}`,
            },
            frame_type: 'first_frame',
          },
        ],
      }
    : baseBody;

  let startRes = await fetch(OPENROUTER_VIDEOS_URL, {
    method: 'POST',
    headers: commonHeaders,
    body: JSON.stringify(requestWithFrame),
  });
  let startRaw = await startRes.text();

  // If the selected video model rejects frame_images or generate_audio with HTTP 400, retry cleanly with core fields
  if (!startRes.ok && startRes.status === 400 && params.firstFrame) {
    startRes = await fetch(OPENROUTER_VIDEOS_URL, {
      method: 'POST',
      headers: commonHeaders,
      body: JSON.stringify(baseBody),
    });
    startRaw = await startRes.text();
  }
  if (!startRes.ok && startRes.status === 400 && /generate_audio|audio/i.test(startRaw)) {
    const noAudioBody = { ...baseBody };
    delete noAudioBody.generate_audio;
    startRes = await fetch(OPENROUTER_VIDEOS_URL, {
      method: 'POST',
      headers: commonHeaders,
      body: JSON.stringify(noAudioBody),
    });
    startRaw = await startRes.text();
  }

  if (!startRes.ok) {
    let detail = startRaw;
    try {
      const parsed = JSON.parse(startRaw);
      detail = parsed?.error?.message || parsed?.message || startRaw;
    } catch {
      // keep raw
    }
    throw new Error(`OpenRouter video error (HTTP ${startRes.status}): ${detail}`);
  }

  const startData = JSON.parse(startRaw) as {
    id?: string;
    status?: string;
    polling_url?: string;
    urls?: string[];
    error?: string | { message?: string };
  };

  const orJobId = startData.id;
  if (!orJobId) {
    throw new Error('OpenRouter video endpoint did not return a job ID.');
  }

  const resolvePollingUrl = (rawUrl?: string): string => {
    if (rawUrl && /^https?:\/\//i.test(rawUrl)) return rawUrl;
    if (rawUrl && rawUrl.startsWith('/')) return `https://openrouter.ai${rawUrl}`;
    return `${OPENROUTER_VIDEOS_URL}/${encodeURIComponent(orJobId)}`;
  };

  const pollUrl = resolvePollingUrl(startData.polling_url);
  let status = (startData.status || 'pending').toLowerCase();
  let finalUrls: string[] = Array.isArray(startData.urls) ? startData.urls : [];

  const startedAt = Date.now();
  const maxWaitMs = 5.5 * 60 * 1000;

  while (
    status !== 'completed' &&
    status !== 'succeeded' &&
    Date.now() - startedAt < maxWaitMs
  ) {
    if (status === 'failed' || status === 'expired' || status === 'cancelled') {
      const errMsg =
        typeof startData.error === 'string'
          ? startData.error
          : startData.error?.message || `Video generation ${status}.`;
      throw new Error(`OpenRouter video generation failed: ${errMsg}`);
    }

    await new Promise((resolve) => setTimeout(resolve, 4000));

    const pollRes = await fetch(pollUrl, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': referer,
        'X-Title': 'BrandPilot',
      },
    });
    const pollRaw = await pollRes.text();
    if (!pollRes.ok) {
      let detail = pollRaw;
      try {
        const parsed = JSON.parse(pollRaw);
        detail = parsed?.error?.message || parsed?.message || pollRaw;
      } catch {
        // keep raw
      }
      throw new Error(`OpenRouter video poll error (HTTP ${pollRes.status}): ${detail}`);
    }

    const pollData = JSON.parse(pollRaw) as {
      status?: string;
      urls?: string[];
      error?: string | { message?: string };
    };

    status = (pollData.status || 'in_progress').toLowerCase();
    if (Array.isArray(pollData.urls) && pollData.urls.length > 0) {
      finalUrls = pollData.urls;
    }

    if (status === 'failed' || status === 'expired' || status === 'cancelled') {
      const errMsg =
        typeof pollData.error === 'string'
          ? pollData.error
          : pollData.error?.message || `Video generation ${status}.`;
      throw new Error(`OpenRouter video generation failed: ${errMsg}`);
    }
  }

  if (status !== 'completed' && status !== 'succeeded') {
    throw new Error('OpenRouter video generation timed out before completion.');
  }

  // Try signed download URL first, then OpenRouter /content endpoint
  const downloadAttempts: Array<{ url: string; headers?: Record<string, string> }> = [];
  for (const signedUrl of finalUrls) {
    if (typeof signedUrl === 'string' && /^https?:\/\//i.test(signedUrl)) {
      downloadAttempts.push({ url: signedUrl });
    }
  }
  downloadAttempts.push({
    url: `${OPENROUTER_VIDEOS_URL}/${encodeURIComponent(orJobId)}/content`,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'HTTP-Referer': referer,
      'X-Title': 'BrandPilot',
    },
  });

  for (const attempt of downloadAttempts) {
    try {
      const vidRes = await fetch(attempt.url, { headers: attempt.headers });
      if (vidRes.ok) {
        const buf = Buffer.from(await vidRes.arrayBuffer());
        if (buf.length > 1000) {
          const contentType = vidRes.headers.get('content-type') || 'video/mp4';
          return {
            buffer: buf,
            mimeType: contentType.includes('video/') ? contentType : 'video/mp4',
            modelUsed: openRouterModel,
          };
        }
      }
    } catch {
      // Try next download attempt
    }
  }

  throw new Error('OpenRouter completed video rendering but MP4 download failed.');
}

app.post('/api/media/video', (req, res) => {
  const hasOpenRouter = Boolean(getOpenRouterKey());
  const hasGemini = Boolean(getGeminiKey());
  if (!hasOpenRouter && !hasGemini) {
    res.status(503).json({
      ok: false,
      error:
        'Neither OPENROUTER_API_KEY nor GEMINI_API_KEY is configured in Settings → Secrets.',
    });
    return;
  }

  const {
    prompt,
    model,
    aspectRatio,
    duration,
    resolution,
    includeBrandAssets,
    sourceAssetId,
  } = req.body ?? {};

  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    res.status(400).json({ ok: false, error: 'Missing ad video prompt.' });
    return;
  }

  const selectedModel =
    typeof model === 'string' && ALLOWED_VIDEO_MODELS.has(model.trim())
      ? model.trim()
      : 'google/gemini-omni-1.2-flash';
  const safeRatio =
    typeof aspectRatio === 'string' && ALLOWED_VIDEO_RATIOS.has(aspectRatio)
      ? (aspectRatio as '9:16' | '16:9')
      : '9:16';
  const safeDuration =
    typeof duration === 'string' && ALLOWED_VIDEO_DURATIONS.has(duration)
      ? (duration as '5s' | '8s' | '10s')
      : '5s';
  const safeResolution =
    typeof resolution === 'string' && ALLOWED_VIDEO_RESOLUTIONS.has(resolution)
      ? (resolution as '720p' | '1080p')
      : '720p';

  const jobId = `job-vid-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const job: MediaJob = {
    id: jobId,
    status: 'running',
    createdAt: Date.now(),
  };
  mediaJobs.set(jobId, job);

  // Prune jobs older than 1 hour
  for (const [key, item] of mediaJobs.entries()) {
    if (Date.now() - item.createdAt > 60 * 60 * 1000) {
      mediaJobs.delete(key);
    }
  }

  // Launch async video generation immediately
  (async () => {
    try {
      const imageRefs: Array<{ data: string; mimeType: string }> = [];
      let firstFrameForOpenRouter: { data: string; mimeType: string } | undefined;

      // If animating a previously generated static ad image, use it as the starting frame
      if (typeof sourceAssetId === 'string' && sourceAssetId.trim()) {
        const cleanSource = path.basename(sourceAssetId.trim());
        const sourcePath = path.join(MEDIA_DIR, cleanSource);
        if (/^[a-zA-Z0-9._-]+$/.test(cleanSource) && fs.existsSync(sourcePath)) {
          const buf = fs.readFileSync(sourcePath);
          const mime = cleanSource.endsWith('.jpg')
            ? 'image/jpeg'
            : cleanSource.endsWith('.webp')
            ? 'image/webp'
            : 'image/png';
          const refObj = { data: buf.toString('base64'), mimeType: mime };
          imageRefs.push(refObj);
          firstFrameForOpenRouter = refObj;
        }
      } else if (includeBrandAssets !== false) {
        imageRefs.push(...loadBrandReferenceImages());
      }

      let videoBuffer: Buffer | null = null;
      let videoMime = 'video/mp4';
      let modelUsed = selectedModel;

      const tryGeminiVideo = async () => {
        const ai = createGeminiClient();
        const inputParts: Array<
          | { type: 'image'; mime_type: string; data: string }
          | { type: 'text'; text: string }
        > = imageRefs.map((ref) => ({
          type: 'image',
          mime_type: ref.mimeType,
          data: ref.data,
        }));
        inputParts.push({ type: 'text', text: prompt.trim() });

        const interaction = await ai.interactions.create(
          {
            model: 'gemini-omni-1.2-flash',
            input: inputParts,
            background: false,
            store: true,
            stream: false,
            response_format: {
              type: 'video',
              aspect_ratio: safeRatio,
              duration: safeDuration,
              resolution: safeResolution,
            },
          } as Parameters<typeof ai.interactions.create>[0],
          { timeout: 300000 }
        );

        const outputVideo = (interaction as unknown as {
          output_video?: { data?: string; uri?: string; mime_type?: string } | null;
          steps?: Array<{
            type?: string;
            content?: Array<{ type?: string; data?: string; uri?: string; mime_type?: string }>;
          }>;
        }).output_video;

        let chosenVideo = outputVideo ?? null;
        if (!chosenVideo) {
          const steps = (interaction as unknown as {
            steps?: Array<{
              type?: string;
              content?: Array<{ type?: string; data?: string; uri?: string; mime_type?: string }>;
            }>;
          }).steps;
          for (const step of steps ?? []) {
            if (step.type === 'model_output') {
              const vid = step.content?.find((c) => c.type === 'video');
              if (vid && (vid.data || vid.uri)) {
                chosenVideo = vid;
                break;
              }
            }
          }
        }

        if (chosenVideo?.mime_type) videoMime = chosenVideo.mime_type;

        if (chosenVideo?.data) {
          return Buffer.from(chosenVideo.data, 'base64');
        }
        if (chosenVideo?.uri) {
          const dl = await fetch(chosenVideo.uri, {
            headers: { 'x-goog-api-key': getGeminiKey() },
          });
          if (!dl.ok) {
            throw new Error(`Failed to download generated video (HTTP ${dl.status}).`);
          }
          return Buffer.from(await dl.arrayBuffer());
        }
        throw new Error('Video model completed without returning video bytes.');
      };

      // Prefer OpenRouter /api/v1/videos first when OPENROUTER_API_KEY is configured
      if (hasOpenRouter) {
        try {
          const orVid = await generateVideoViaOpenRouter({
            model: selectedModel,
            prompt: prompt.trim(),
            aspectRatio: safeRatio,
            duration: safeDuration,
            resolution: safeResolution,
            firstFrame: firstFrameForOpenRouter,
          });
          videoBuffer = orVid.buffer;
          videoMime = orVid.mimeType;
          modelUsed = orVid.modelUsed;
        } catch (orErr) {
          if (hasGemini) {
            try {
              videoBuffer = await tryGeminiVideo();
              modelUsed = 'gemini-omni-1.2-flash';
            } catch {
              // Surface the primary OpenRouter error rather than a secondary fallback error
              throw orErr;
            }
          } else {
            throw orErr;
          }
        }
      } else {
        videoBuffer = await tryGeminiVideo();
        modelUsed = 'gemini-omni-1.2-flash';
      }

      if (!videoBuffer || videoBuffer.length === 0) {
        throw new Error(
          'Video model completed without returning video bytes. Try simplifying the scene description.'
        );
      }

      const id = `ad-vid-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const filename = `${id}.${extForMime(videoMime)}`;
      const filePath = path.join(MEDIA_DIR, filename);
      fs.writeFileSync(filePath, videoBuffer);

      job.status = 'completed';
      job.asset = {
        id: filename,
        kind: 'video',
        url: `/api/media/asset/${filename}`,
        mimeType: videoMime,
        modelUsed,
        aspectRatio: safeRatio,
        duration: safeDuration,
        resolution: safeResolution,
        prompt: prompt.trim(),
        createdAt: new Date().toISOString(),
      };
    } catch (err: unknown) {
      const formatted = formatGeminiError(err, 'Ad video generation failed');
      job.status = 'failed';
      job.error = formatted.message;
    }
  })();

  res.json({ ok: true, jobId });
});

app.get('/api/media/jobs/:jobId', (req, res) => {
  const job = mediaJobs.get(req.params.jobId);
  if (!job) {
    res.status(404).json({ ok: false, error: 'Media generation job not found.' });
    return;
  }
  res.json({
    ok: true,
    status: job.status,
    asset: job.asset,
    error: job.error,
  });
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`BrandPilot server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BrandPilot server:', err);
  process.exit(1);
});
