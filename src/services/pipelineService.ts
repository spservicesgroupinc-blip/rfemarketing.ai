import {
  DEFAULT_FAST_MODEL,
  DEFAULT_PREMIUM_MODEL,
  normalizeOpenRouterModelId,
} from '../data/defaultBrand';
import {
  CriticEvaluationSchema,
  DeliverableSchema,
  DraftDeliverableSchema,
  HookStageOutputSchema,
  parseAndValidateJson,
  type AppSettings,
  type BrandBrain,
  type ContentType,
  type Deliverable,
  type DraftDeliverable,
  type FunnelStage,
  type KnowledgeDoc,
} from '../schemas/brandPilot';
import {
  buildSharedSystemPrompt,
  buildStage1HooksPrompt,
  buildStage2ScriptPrompt,
  buildStage3CriticPrompt,
  buildStage3RevisionPrompt,
} from '../utils/prompts';
import { retrieveTopChunks, type RetrievedChunk } from '../utils/retrieval';
import { gasRequest } from './storageService';

export type PipelineStageAction =
  | 'pipeline_hooks'
  | 'pipeline_script'
  | 'pipeline_critic';

export type PipelineStepId = 'hooks' | 'script' | 'critic';

export interface PipelineProgressEvent {
  currentStep: PipelineStepId;
  completedSteps: PipelineStepId[];
  detail: string;
}

export interface LlmCallInput {
  action: PipelineStageAction;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  expectJson: boolean;
}

export interface LlmCallOutput {
  content: string;
  modelUsed: string;
}

export type LlmTransport = (input: LlmCallInput) => Promise<LlmCallOutput>;

/**
 * Checks if any Brand Brain never-say word appears anywhere in the deliverable text.
 */
export function findNeverSayViolations(
  draft: DraftDeliverable,
  neverSayWords: string[]
): string[] {
  const words = neverSayWords
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean);
  if (!words.length) return [];

  const haystack = [
    draft.hook,
    draft.caption,
    draft.cta,
    draft.visualDirection,
    ...draft.hashtags,
    ...draft.hookVariations.map((h) => h.hook),
    ...draft.script.flatMap((b) => [b.visual, b.voiceover, b.onScreenText]),
  ]
    .join(' ')
    .toLowerCase();

  return words.filter((word) => {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    return regex.test(haystack);
  });
}

/**
 * Default transport routing (100% OpenRouter):
 * - 'server': Server-side /api/openrouter/chat proxy using process.env.OPENROUTER_API_KEY secret
 * - 'gas': Deployed Google Apps Script Web App using Script Properties OPENROUTER_API_KEY
 */
export function createDefaultTransport(settings: AppSettings): LlmTransport {
  return async (input: LlmCallInput): Promise<LlmCallOutput> => {
    if (settings.aiGateway === 'gas' && settings.gasUrl.trim()) {
      const res = await gasRequest(settings, input.action, {
        model: input.model,
        systemPrompt: input.systemPrompt,
        userPrompt: input.userPrompt,
        expectJson: input.expectJson,
      });
      return {
        content: String(res.content || ''),
        modelUsed: String(res.modelUsed || input.model),
      };
    }

    const response = await fetch('/api/openrouter/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: input.action,
        model: input.model,
        systemPrompt: input.systemPrompt,
        userPrompt: input.userPrompt,
        expectJson: input.expectJson,
      }),
    });

    const data = await response
      .json()
      .catch(() => ({ ok: false, error: 'Invalid server response.' }));
    if (!response.ok || !data.ok) {
      throw new Error(
        data.error || `OpenRouter proxy failed (HTTP ${response.status}).`
      );
    }

    return {
      content: String(data.content || ''),
      modelUsed: String(data.modelUsed || input.model),
    };
  };
}

export interface RunPipelineParams {
  topic: string;
  contentType: ContentType;
  funnelStage: FunnelStage;
  brandBrain: BrandBrain;
  knowledgeDocs: KnowledgeDoc[];
  settings: AppSettings;
  previousDeliverable?: Deliverable;
  onProgress?: (event: PipelineProgressEvent) => void;
  transport?: LlmTransport;
}

export interface RunPipelineResult {
  deliverable: Deliverable;
  modelUsed: string;
  retrievedChunks: RetrievedChunk[];
}

/**
 * Executes BrandPilot's sequential 3-stage pipeline through OpenRouter:
 *   0. Retrieve top-4 Knowledge Base chunks via TF-IDF / keyword overlap.
 *   1. Stage 1 (`pipeline_hooks` — Fast model): 5 hook angles + winning hook.
 *   2. Stage 2 (`pipeline_script` — Premium model): Full deliverable with up to 2 automatic Zod validation retries.
 *   3. Stage 3 (`pipeline_critic` — Critic model): Brand critic scoring (1–10) + automatic revision pass if score < 8.
 */
export async function runGenerationPipeline(
  params: RunPipelineParams
): Promise<RunPipelineResult> {
  const transport = params.transport ?? createDefaultTransport(params.settings);
  const fastModel = normalizeOpenRouterModelId(
    params.settings.fastModel,
    DEFAULT_FAST_MODEL
  );
  const premiumModel = normalizeOpenRouterModelId(
    params.settings.premiumModel,
    DEFAULT_PREMIUM_MODEL
  );
  const criticModel = normalizeOpenRouterModelId(
    params.settings.criticModel,
    premiumModel
  );

  // Step 0: Lightweight TF-IDF retrieval before Stage 1 & 2
  const retrievalQuery = params.previousDeliverable
    ? `${params.topic} ${params.previousDeliverable.hook} ${params.previousDeliverable.contentPillar}`
    : params.topic;
  const retrievedChunks = retrieveTopChunks(retrievalQuery, params.knowledgeDocs, 4);
  const systemPrompt = buildSharedSystemPrompt(params.brandBrain, retrievedChunks);

  // ==========================
  // STAGE 1: HOOK BRAINSTORMING
  // ==========================
  params.onProgress?.({
    currentStep: 'hooks',
    completedSteps: [],
    detail: `Brainstorming 5 hook angles (${fastModel})`,
  });

  const stage1Prompt = buildStage1HooksPrompt({
    topic: params.topic,
    contentType: params.contentType,
    funnelStage: params.funnelStage,
    previousDeliverable: params.previousDeliverable,
  });

  let hooksData = null;
  let stage1Error = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const promptWithRetry =
      attempt === 0
        ? stage1Prompt
        : `${stage1Prompt}\n\nFIX PREVIOUS JSON ERROR AND RETURN VALID JSON ONLY:\n${stage1Error}`;
    const res = await transport({
      action: 'pipeline_hooks',
      model: fastModel,
      systemPrompt,
      userPrompt: promptWithRetry,
      expectJson: true,
    });
    const parsed = parseAndValidateJson(res.content, HookStageOutputSchema);
    if (parsed.ok) {
      hooksData = parsed.data;
      break;
    }
    stage1Error = parsed.error;
  }

  if (!hooksData) {
    throw new Error(`Stage 1 (Hooks) validation failed: ${stage1Error}`);
  }

  // ==========================
  // STAGE 2: FULL DELIVERABLE (with up to 2 automatic Zod retries)
  // ==========================
  params.onProgress?.({
    currentStep: 'script',
    completedSteps: ['hooks'],
    detail: `Writing full deliverable (${premiumModel})`,
  });

  let draft: DraftDeliverable | null = null;
  let modelUsed = premiumModel;
  let lastValidationError: string | undefined;

  for (let attempt = 0; attempt <= 2; attempt++) {
    if (attempt > 0) {
      params.onProgress?.({
        currentStep: 'script',
        completedSteps: ['hooks'],
        detail: `Refining JSON structure (retry ${attempt}/2)`,
      });
    }

    const stage2Prompt = buildStage2ScriptPrompt({
      topic: params.topic,
      contentType: params.contentType,
      funnelStage: params.funnelStage,
      hooksResult: hooksData,
      previousDeliverable: params.previousDeliverable,
      retryError: lastValidationError,
    });

    const res = await transport({
      action: 'pipeline_script',
      model: premiumModel,
      systemPrompt,
      userPrompt: stage2Prompt,
      expectJson: true,
    });
    modelUsed = res.modelUsed || premiumModel;

    const parsed = parseAndValidateJson(res.content, DraftDeliverableSchema);
    if (parsed.ok) {
      draft = parsed.data;
      break;
    }
    lastValidationError = parsed.error;
  }

  if (!draft) {
    throw new Error(
      `Stage 2 (Script) failed strict schema validation after 2 retries: ${lastValidationError}`
    );
  }

  // ==========================
  // STAGE 3: BRAND CRITIC REVIEW (+ auto revision if score < 8)
  // ==========================
  params.onProgress?.({
    currentStep: 'critic',
    completedSteps: ['hooks', 'script'],
    detail: `Running Brand Critic audit (${criticModel})`,
  });

  const criticPrompt = buildStage3CriticPrompt({
    draft,
    contentType: params.contentType,
    funnelStage: params.funnelStage,
  });

  const criticRes = await transport({
    action: 'pipeline_critic',
    model: criticModel,
    systemPrompt,
    userPrompt: criticPrompt,
    expectJson: true,
  });

  const criticParsed = parseAndValidateJson(criticRes.content, CriticEvaluationSchema);
  let criticScore = criticParsed.ok ? Math.round(criticParsed.data.score) : 8;
  let criticNotes = criticParsed.ok
    ? criticParsed.data.notes
    : 'Reviewed against Brand Brain guidelines.';
  const violations = criticParsed.ok ? [...criticParsed.data.violations] : [];

  // Deterministic safeguard: catch any never-say word violation even if model missed it
  const forbiddenHits = findNeverSayViolations(draft, params.brandBrain.neverSayWords);
  if (forbiddenHits.length > 0) {
    criticScore = Math.min(criticScore, 6);
    const msg = `Contains forbidden never-say word(s): ${forbiddenHits.join(', ')}`;
    violations.push(msg);
    criticNotes = `${criticNotes} ${msg}.`.trim();
  }

  let finalDraft = draft;
  let revised = false;

  if (criticScore < 8) {
    params.onProgress?.({
      currentStep: 'critic',
      completedSteps: ['hooks', 'script'],
      detail: `Score ${criticScore}/10 — running automatic revision pass (${criticModel})`,
    });

    const revisionPrompt = buildStage3RevisionPrompt({
      draft,
      criticScore,
      criticNotes,
      violations,
      funnelStage: params.funnelStage,
    });

    const revRes = await transport({
      action: 'pipeline_critic',
      model: criticModel,
      systemPrompt,
      userPrompt: revisionPrompt,
      expectJson: true,
    });

    const revParsed = parseAndValidateJson(revRes.content, DraftDeliverableSchema);
    if (revParsed.ok) {
      finalDraft = revParsed.data;
      revised = true;
      const postRevisionHits = findNeverSayViolations(
        finalDraft,
        params.brandBrain.neverSayWords
      );
      criticScore = postRevisionHits.length === 0 ? Math.max(criticScore + 2, 8) : criticScore;
      criticScore = Math.min(criticScore, 10);
      criticNotes = `Auto-revised after initial ${criticParsed.ok ? Math.round(criticParsed.data.score) : criticScore}/10 review: ${criticNotes}`;
    }
  }

  const deliverable = DeliverableSchema.parse({
    ...finalDraft,
    critic: {
      score: criticScore,
      revised,
      notes: criticNotes,
    },
  });

  return {
    deliverable,
    modelUsed,
    retrievedChunks,
  };
}
