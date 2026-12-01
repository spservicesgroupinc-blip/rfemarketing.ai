import { z } from 'zod';

export const ContentTypeSchema = z.enum(['reel', 'ad', 'caption']);
export type ContentType = z.infer<typeof ContentTypeSchema>;

export const FunnelStageSchema = z.enum(['awareness', 'consideration', 'conversion']);
export type FunnelStage = z.infer<typeof FunnelStageSchema>;

export const ContentPillarSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
});
export type ContentPillar = z.infer<typeof ContentPillarSchema>;

export const BrandBrainSchema = z.object({
  id: z.string().default('primary'),
  name: z.string().min(1, 'Brand name is required'),
  mission: z.string(),
  toneAdjectives: z.array(z.string()),
  neverSayWords: z.array(z.string()),
  positioningStatement: z.string(),
  audiencePersona: z.string(),
  productTruthSheet: z.string(),
  contentPillars: z.array(ContentPillarSchema),
  visualStyle: z.string(),
  goldStandardExamples: z.string(),
  updatedAt: z.string().optional(),
});
export type BrandBrain = z.infer<typeof BrandBrainSchema>;

export const KnowledgeDocSchema = z.object({
  id: z.string(),
  driveFileId: z.string().optional().default(''),
  filename: z.string().min(1),
  mimeType: z.string().default('text/plain'),
  extractedText: z.string(),
  createdAt: z.string(),
});
export type KnowledgeDoc = z.infer<typeof KnowledgeDocSchema>;

export const HookVariationSchema = z.object({
  hook: z.string().min(1),
  angle: z.string().min(1),
});
export type HookVariation = z.infer<typeof HookVariationSchema>;

export const HookStageOutputSchema = z.object({
  hookVariations: z.array(HookVariationSchema).min(5).max(5),
  winningHook: z.string().min(1),
  winningAngle: z.string().min(1),
  rationale: z.string().optional().default(''),
});
export type HookStageOutput = z.infer<typeof HookStageOutputSchema>;

export const ScriptBeatSchema = z.object({
  timestamp: z.string().min(1),
  visual: z.string().min(1),
  voiceover: z.string().min(1),
  onScreenText: z.string(),
});
export type ScriptBeat = z.infer<typeof ScriptBeatSchema>;

export const CriticSchema = z.object({
  score: z.number().min(1).max(10),
  revised: z.boolean(),
  notes: z.string(),
});
export type CriticResult = z.infer<typeof CriticSchema>;

/**
 * Strict BrandPilot deliverable schema enforced after Stage 2 & Stage 3.
 */
export const DeliverableSchema = z.object({
  contentPillar: z.string().min(1),
  funnelStage: FunnelStageSchema,
  hook: z.string().min(1),
  script: z.array(ScriptBeatSchema).min(1),
  caption: z.string().min(1),
  hashtags: z.array(z.string()),
  cta: z.string().min(1),
  visualDirection: z.string().min(1),
  hookVariations: z.array(HookVariationSchema).min(1),
  critic: CriticSchema,
});
export type Deliverable = z.infer<typeof DeliverableSchema>;

export const DraftDeliverableSchema = DeliverableSchema.omit({ critic: true });
export type DraftDeliverable = z.infer<typeof DraftDeliverableSchema>;

export const CriticEvaluationSchema = z.object({
  score: z.number().min(1).max(10),
  notes: z.string().min(1),
  violations: z.array(z.string()).optional().default([]),
});
export type CriticEvaluation = z.infer<typeof CriticEvaluationSchema>;

export const GeneratedMediaAssetSchema = z.object({
  id: z.string(),
  kind: z.enum(['image', 'video']),
  url: z.string().min(1),
  mimeType: z.string(),
  modelUsed: z.string(),
  aspectRatio: z.string(),
  duration: z.string().optional(),
  resolution: z.string().optional(),
  prompt: z.string(),
  createdAt: z.string(),
});
export type GeneratedMediaAsset = z.infer<typeof GeneratedMediaAssetSchema>;

export const ChatMessageSchema = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant']),
  text: z.string(),
  contentType: ContentTypeSchema.optional(),
  funnelStage: FunnelStageSchema.optional(),
  deliverable: DeliverableSchema.optional(),
  mediaAssets: z.array(GeneratedMediaAssetSchema).optional(),
  modelUsed: z.string().optional(),
  rating: z.enum(['up', 'down']).optional(),
  error: z.string().optional(),
  retrievedSources: z.array(z.string()).optional(),
  createdAt: z.string(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const ChatSessionSchema = z.object({
  id: z.string(),
  title: z.string(),
  contentType: ContentTypeSchema,
  funnelStage: FunnelStageSchema,
  starred: z.boolean().default(false),
  messages: z.array(ChatMessageSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ChatSession = z.infer<typeof ChatSessionSchema>;

export const AiGatewaySchema = z.enum(['server', 'gas']);
export type AiGateway = z.infer<typeof AiGatewaySchema>;

export const SettingsSchema = z.object({
  gasUrl: z
    .string()
    .default(
      'https://script.google.com/macros/s/AKfycbylsdkYyBchWRSoY0ZtfGBooM-0ZdM-UtbglN1aeaSJ-KYoLdz9r2FHQU7n5VrBhfKz/exec'
    ),
  aiGateway: AiGatewaySchema.default('server'),
  fastModel: z.string().default('google/gemini-2.5-flash'),
  premiumModel: z.string().default('anthropic/claude-sonnet-4.5'),
  criticModel: z.string().default('anthropic/claude-sonnet-4.5'),
  imageModel: z.string().default('google/gemini-nano-banana-2.1'),
  videoModel: z.string().default('google/gemini-omni-1.2-flash'),
});
export type AppSettings = z.infer<typeof SettingsSchema>;

export const ExportBundleSchema = z.object({
  version: z.number().optional().default(1),
  exportedAt: z.string().optional(),
  brandBrain: BrandBrainSchema,
  knowledgeDocs: z.array(KnowledgeDocSchema).default([]),
  sessions: z.array(ChatSessionSchema).default([]),
});
export type ExportBundle = z.infer<typeof ExportBundleSchema>;

/**
 * Strips markdown code fences and extracts the outermost JSON object from raw LLM output.
 */
export function extractJsonString(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return candidate.slice(firstBrace, lastBrace + 1);
  }
  return candidate;
}

/**
 * Parses and validates raw text against a Zod schema, returning a crisp error string for retries.
 */
export function parseAndValidateJson<T>(
  raw: string,
  schema: z.ZodType<T>
): { ok: true; data: T } | { ok: false; error: string } {
  const jsonText = extractJsonString(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `Invalid JSON syntax: ${msg}` };
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
      .join('; ');
    return { ok: false, error: `Schema validation failed: ${issues}` };
  }

  return { ok: true, data: result.data };
}

export type AppMode = 'create' | 'research' | 'strategy';

export const CONTENT_TYPE_LABELS: Record<ContentType, string> = {
  reel: 'Reel Script',
  ad: 'Ad Copy',
  caption: 'Caption Set',
};

export const FUNNEL_STAGE_LABELS: Record<FunnelStage, string> = {
  awareness: 'Awareness',
  consideration: 'Consideration',
  conversion: 'Conversion',
};
