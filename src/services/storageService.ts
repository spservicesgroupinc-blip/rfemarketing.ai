import {
  DEFAULT_BRAND_BRAIN,
  DEFAULT_FAST_MODEL,
  DEFAULT_GAS_URL,
  DEFAULT_IMAGE_MODEL,
  DEFAULT_KNOWLEDGE_DOCS,
  DEFAULT_PREMIUM_MODEL,
  DEFAULT_SETTINGS,
  DEFAULT_VIDEO_MODEL,
  normalizeOpenRouterModelId,
} from '../data/defaultBrand';
import {
  BrandBrainSchema,
  ChatSessionSchema,
  KnowledgeDocSchema,
  SettingsSchema,
  type AppSettings,
  type BrandBrain,
  type ChatSession,
  type ContentType,
  type Deliverable,
  type FunnelStage,
  type KnowledgeDoc,
} from '../schemas/brandPilot';
import { z } from 'zod';

const KEYS = {
  brandBrain: 'brandpilot:brandBrain:v1',
  brandCustomized: 'brandpilot:brandCustomized:v1',
  knowledgeDocs: 'brandpilot:knowledgeDocs:v1',
  sessions: 'brandpilot:sessions:v1',
  settings: 'brandpilot:settings:v2',
};

export interface LocalAppState {
  brandBrain: BrandBrain;
  brandCustomized: boolean;
  knowledgeDocs: KnowledgeDoc[];
  sessions: ChatSession[];
  settings: AppSettings;
}

function safeRead<T>(key: string, schema: z.ZodType<T>, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const result = schema.safeParse(parsed);
    return result.success ? result.data : fallback;
  } catch {
    return fallback;
  }
}

export function loadLocalState(): LocalAppState {
  const brandBrain = safeRead(KEYS.brandBrain, BrandBrainSchema, DEFAULT_BRAND_BRAIN);
  const knowledgeDocs = safeRead(
    KEYS.knowledgeDocs,
    z.array(KnowledgeDocSchema),
    DEFAULT_KNOWLEDGE_DOCS
  );
  const sessions = safeRead(KEYS.sessions, z.array(ChatSessionSchema), []);
  const loadedSettings = safeRead(KEYS.settings, SettingsSchema, DEFAULT_SETTINGS);
  const settings: AppSettings = {
    ...loadedSettings,
    gasUrl: loadedSettings.gasUrl || DEFAULT_GAS_URL,
    fastModel: normalizeOpenRouterModelId(loadedSettings.fastModel, DEFAULT_FAST_MODEL),
    premiumModel: normalizeOpenRouterModelId(
      loadedSettings.premiumModel,
      DEFAULT_PREMIUM_MODEL
    ),
    criticModel: normalizeOpenRouterModelId(
      loadedSettings.criticModel,
      DEFAULT_PREMIUM_MODEL
    ),
    imageModel: normalizeOpenRouterModelId(
      loadedSettings.imageModel,
      DEFAULT_IMAGE_MODEL
    ),
    videoModel: normalizeOpenRouterModelId(
      loadedSettings.videoModel,
      DEFAULT_VIDEO_MODEL
    ),
  };
  if (
    settings.fastModel !== loadedSettings.fastModel ||
    settings.premiumModel !== loadedSettings.premiumModel ||
    settings.criticModel !== loadedSettings.criticModel ||
    settings.imageModel !== loadedSettings.imageModel ||
    settings.videoModel !== loadedSettings.videoModel
  ) {
    saveLocalSettings(settings);
  }
  const brandCustomized = window.localStorage.getItem(KEYS.brandCustomized) === 'true';

  return {
    brandBrain,
    brandCustomized,
    knowledgeDocs,
    sessions,
    settings,
  };
}

export function saveLocalBrandBrain(brand: BrandBrain, customized = true): void {
  window.localStorage.setItem(KEYS.brandBrain, JSON.stringify(brand));
  if (customized) {
    window.localStorage.setItem(KEYS.brandCustomized, 'true');
  }
}

export function saveLocalKnowledgeDocs(docs: KnowledgeDoc[]): void {
  window.localStorage.setItem(KEYS.knowledgeDocs, JSON.stringify(docs));
}

export function saveLocalSessions(sessions: ChatSession[]): void {
  window.localStorage.setItem(KEYS.sessions, JSON.stringify(sessions));
}

export function saveLocalSettings(settings: AppSettings): void {
  window.localStorage.setItem(KEYS.settings, JSON.stringify(settings));
}

export interface GasResponse {
  ok: boolean;
  error?: string;
  [key: string]: unknown;
}

/**
 * CORS-safe POST transport for Google Apps Script Web Apps.
 * Uses text/plain;charset=utf-8 to prevent browser OPTIONS preflight rejections.
 */
export async function gasRequest<T extends GasResponse = GasResponse>(
  settings: AppSettings,
  action: string,
  extraPayload: Record<string, unknown> = {}
): Promise<T> {
  const url = settings.gasUrl.trim();
  if (!url) {
    throw new Error('GAS Web App URL is not configured.');
  }

  const response = await fetch(url, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action,
      ...extraPayload,
    }),
  });

  const rawText = await response.text();
  if (!response.ok) {
    throw new Error(`GAS HTTP ${response.status}: ${rawText.slice(0, 200)}`);
  }

  let parsed: T;
  try {
    parsed = JSON.parse(rawText) as T;
  } catch {
    throw new Error(
      'GAS returned non-JSON output. Verify the Web App is deployed with "Who has access: Anyone" and uses the latest Code.gs.'
    );
  }

  if (!parsed.ok) {
    throw new Error(parsed.error || 'GAS backend returned an error.');
  }

  return parsed;
}

export async function testGasConnection(settings: AppSettings): Promise<{
  message: string;
  hasOpenRouterKey: boolean;
}> {
  const res = await gasRequest(settings, 'ping');
  return {
    message: String(res.message || 'Connected to GAS backend.'),
    hasOpenRouterKey: Boolean(res.hasOpenRouterKey),
  };
}

export async function initializeGasWorkspace(settings: AppSettings): Promise<{
  spreadsheetUrl?: string;
  folderName?: string;
}> {
  const res = await gasRequest(settings, 'init');
  return {
    spreadsheetUrl: typeof res.spreadsheetUrl === 'string' ? res.spreadsheetUrl : undefined,
    folderName: typeof res.folderName === 'string' ? res.folderName : undefined,
  };
}

export async function syncStateFromGas(settings: AppSettings): Promise<{
  brandBrain: BrandBrain | null;
  knowledgeDocs: KnowledgeDoc[];
  sessions: ChatSession[];
}> {
  const res = await gasRequest(settings, 'get_state');
  const brandRes = BrandBrainSchema.safeParse(res.brandBrain);
  const docsRes = z.array(KnowledgeDocSchema).safeParse(res.knowledgeDocs);
  const sessionsRes = z.array(ChatSessionSchema).safeParse(res.sessions);

  return {
    brandBrain: brandRes.success ? brandRes.data : null,
    knowledgeDocs: docsRes.success ? docsRes.data : [],
    sessions: sessionsRes.success ? sessionsRes.data : [],
  };
}

export async function persistBrandBrain(
  settings: AppSettings,
  brandBrain: BrandBrain
): Promise<void> {
  saveLocalBrandBrain(brandBrain, true);
  if (settings.gasUrl.trim()) {
    await gasRequest(settings, 'save_brand_brain', { brandBrain });
  }
}

export async function uploadKnowledgeDocRemote(
  settings: AppSettings,
  doc: KnowledgeDoc & { base64Content?: string }
): Promise<KnowledgeDoc> {
  if (!settings.gasUrl.trim()) {
    return {
      id: doc.id,
      driveFileId: '',
      filename: doc.filename,
      mimeType: doc.mimeType,
      extractedText: doc.extractedText,
      createdAt: doc.createdAt,
    };
  }

  const res = await gasRequest(settings, 'upload_doc', { doc });
  const parsed = KnowledgeDocSchema.safeParse(res.doc);
  if (parsed.success) {
    return parsed.data;
  }
  return {
    id: doc.id,
    driveFileId: '',
    filename: doc.filename,
    mimeType: doc.mimeType,
    extractedText: doc.extractedText,
    createdAt: doc.createdAt,
  };
}

export async function deleteKnowledgeDocRemote(
  settings: AppSettings,
  id: string
): Promise<void> {
  if (settings.gasUrl.trim()) {
    await gasRequest(settings, 'delete_doc', { id });
  }
}

export async function persistSessionRemote(
  settings: AppSettings,
  session: ChatSession
): Promise<void> {
  if (settings.gasUrl.trim()) {
    await gasRequest(settings, 'save_session', { session });
  }
}

export async function deleteSessionRemote(
  settings: AppSettings,
  id: string
): Promise<void> {
  if (settings.gasUrl.trim()) {
    await gasRequest(settings, 'delete_session', { id });
  }
}

export async function persistGeneratedContentRemote(
  settings: AppSettings,
  record: {
    id: string;
    sessionId: string;
    type: ContentType;
    topic: string;
    funnelStage: FunnelStage;
    content: Deliverable;
    modelUsed: string;
    criticScore: number;
    rating?: string;
    createdAt: string;
  }
): Promise<void> {
  if (settings.gasUrl.trim()) {
    await gasRequest(settings, 'save_content', { record });
  }
}

export async function rateGeneratedContentRemote(
  settings: AppSettings,
  id: string,
  rating: 'up' | 'down' | ''
): Promise<void> {
  if (settings.gasUrl.trim()) {
    await gasRequest(settings, 'rate_content', { id, rating });
  }
}
