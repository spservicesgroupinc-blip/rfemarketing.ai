import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BRAND_BRAIN,
  DEFAULT_FAST_MODEL,
  DEFAULT_KNOWLEDGE_DOCS,
  DEFAULT_PREMIUM_MODEL,
  DEFAULT_SETTINGS,
  MODEL_PRESETS,
  RETIRED_MODEL_MIGRATIONS,
  normalizeOpenRouterModelId,
} from '../data/defaultBrand';
import {
  DeliverableSchema,
  GeneratedMediaAssetSchema,
  extractJsonString,
  parseAndValidateJson,
} from '../schemas/brandPilot';
import { chunkText, retrieveTopChunks } from './retrieval';
import { buildSharedSystemPrompt } from './prompts';
import { buildAdImagePrompt, buildAdVideoPrompt } from './mediaPrompts';
import {
  findNeverSayViolations,
  runGenerationPipeline,
  type LlmCallInput,
  type LlmCallOutput,
} from '../services/pipelineService';

test('chunkText splits long documents cleanly into bounded chunks', () => {
  const doc = Array.from({ length: 8 }, (_, i) => `Paragraph ${i + 1}: Spray foam rig maintenance keeps pressure steady on wood frame jobsites.`).join('\n\n');
  const chunks = chunkText(doc, 220);
  assert.ok(chunks.length >= 3, 'Should split into multiple chunks');
  for (const chunk of chunks) {
    assert.ok(chunk.length > 0);
  }
});

test('retrieveTopChunks ranks relevant knowledge chunks ahead of unrelated docs', () => {
  const docs = [
    ...DEFAULT_KNOWLEDGE_DOCS,
    {
      id: 'doc-unrelated',
      driveFileId: '',
      filename: 'Office_Lunch_Menu.txt',
      mimeType: 'text/plain',
      extractedText: 'Tuesday cafeteria menu features tomato soup, grilled cheese, and iced lemonade.',
      createdAt: '2026-01-01T00:00:00Z',
    },
  ];

  const top = retrieveTopChunks('wood-frame residential dual analog pressure gauges', docs, 2);
  assert.equal(top.length, 2);
  assert.notEqual(top[0].filename, 'Office_Lunch_Menu.txt');
  assert.ok(top[0].score > 0);
});

test('extractJsonString strips markdown fences and surrounding prose', () => {
  const raw = 'Here is your JSON:\n```json\n{"score": 9, "notes": "Great"}\n```\nHope this helps!';
  assert.equal(extractJsonString(raw), '{"score": 9, "notes": "Great"}');
});

test('parseAndValidateJson returns actionable Zod error on malformed deliverable', () => {
  const res = parseAndValidateJson('{"hook": "Short"}', DeliverableSchema);
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.match(res.error, /Schema validation failed/);
  }
});

test('buildSharedSystemPrompt injects Brand Brain, never-say words, and fact-check guardrails', () => {
  const chunks = retrieveTopChunks('wood-frame proportioner', DEFAULT_KNOWLEDGE_DOCS, 4);
  const prompt = buildSharedSystemPrompt(DEFAULT_BRAND_BRAIN, chunks);
  assert.match(prompt, /## BRAND BRAIN/);
  assert.match(prompt, /## RETRIEVED COMPANY KNOWLEDGE/);
  assert.match(prompt, /\[NEEDS FACT CHECK\]/);
  assert.match(prompt, /game-changer/);
});

test('runGenerationPipeline retries Stage 2 on Zod error and auto-revises when Critic score < 8', async () => {
  let stage2Attempts = 0;
  let stage3Calls = 0;
  const progressLog: string[] = [];

  const validHooks = JSON.stringify({
    hookVariations: [
      { hook: 'Your crew loses money every time pressure drops.', angle: 'pain point' },
      { hook: 'Why do pros check dual gauges before every pass?', angle: 'curiosity' },
      { hook: 'Stop babying indoor rigs on wood-frame jobsites.', angle: 'contrarian' },
      { hook: 'Built for crews running full-day wall cavities.', angle: 'social proof' },
      { hook: 'Upgrade your proportioner at rfefoamequipment.com.', angle: 'direct offer' },
    ],
    winningHook: 'Your crew loses money every time pressure drops.',
    winningAngle: 'pain point',
    rationale: 'Hits contractor downtime pain in under 2 seconds.',
  });

  const draftWithForbiddenWord = JSON.stringify({
    contentPillar: 'Jobsite Proof & Durability',
    funnelStage: 'awareness',
    hook: 'Your crew loses money every time pressure drops.',
    script: [
      {
        timestamp: '0:00-0:02',
        visual: 'Tight shot of dual pressure gauges holding steady on RFE rig.',
        voiceover: 'This game-changer stops crew downtime cold.',
        onScreenText: 'STOP PRESSURE DROPS',
      },
    ],
    caption: 'Keep your crew spraying all day on wood-frame builds.',
    hashtags: ['#SprayFoam', '#RFEFoamEquipment'],
    cta: 'Explore the rig lineup at rfefoamequipment.com.',
    visualDirection: 'High-contrast jobsite framing with steel blue rig focal point.',
    hookVariations: [
      { hook: 'Your crew loses money every time pressure drops.', angle: 'pain point' },
    ],
  });

  const cleanRevisedDraft = JSON.stringify({
    contentPillar: 'Jobsite Proof & Durability',
    funnelStage: 'awareness',
    hook: 'Your crew loses money every time pressure drops.',
    script: [
      {
        timestamp: '0:00-0:02',
        visual: 'Tight shot of dual analog pressure gauges holding steady on RFE rig.',
        voiceover: 'Your crew loses money every time pressure drops mid-pour.',
        onScreenText: 'NO MORE PRESSURE DROPS',
      },
    ],
    caption: 'Built for wood-frame jobsites where steady ratio balance keeps schedules moving.',
    hashtags: ['#SprayFoam', '#RFEFoamEquipment'],
    cta: 'See the full rig lineup at rfefoamequipment.com.',
    visualDirection: 'Raw jobsite lighting, fast 2-second cuts, crisp white and gold on-screen text.',
    hookVariations: [
      { hook: 'Your crew loses money every time pressure drops.', angle: 'pain point' },
    ],
  });

  const routedModels: Record<string, string[]> = {
    pipeline_hooks: [],
    pipeline_script: [],
    pipeline_critic: [],
  };

  const customSettings = {
    ...DEFAULT_SETTINGS,
    fastModel: 'google/gemini-2.5-flash',
    premiumModel: 'openai/gpt-4.1',
    criticModel: 'anthropic/claude-sonnet-4.5',
  };

  const mockTransport = async (input: LlmCallInput): Promise<LlmCallOutput> => {
    routedModels[input.action].push(input.model);
    if (input.action === 'pipeline_hooks') {
      return { content: validHooks, modelUsed: input.model };
    }
    if (input.action === 'pipeline_script') {
      stage2Attempts += 1;
      if (stage2Attempts === 1) {
        // First attempt intentionally fails Zod validation
        return { content: '{"hook": "incomplete json"}', modelUsed: input.model };
      }
      // Second attempt receives exact retry error and returns valid JSON (with a forbidden word)
      assert.match(input.userPrompt, /Schema validation failed/);
      return { content: draftWithForbiddenWord, modelUsed: input.model };
    }
    if (input.action === 'pipeline_critic') {
      stage3Calls += 1;
      if (stage3Calls === 1) {
        return {
          content: JSON.stringify({
            score: 6,
            notes: 'Used banned word "game-changer" in beat 1.',
            violations: ['Remove never-say word: game-changer'],
          }),
          modelUsed: input.model,
        };
      }
      return { content: cleanRevisedDraft, modelUsed: input.model };
    }
    throw new Error(`Unexpected action ${input.action}`);
  };

  const result = await runGenerationPipeline({
    topic: 'Preventing pressure drops on wood-frame spray jobs',
    contentType: 'reel',
    funnelStage: 'awareness',
    brandBrain: DEFAULT_BRAND_BRAIN,
    knowledgeDocs: DEFAULT_KNOWLEDGE_DOCS,
    settings: customSettings,
    onProgress: (ev) => progressLog.push(`${ev.currentStep}:${ev.detail}`),
    transport: mockTransport,
  });

  assert.equal(stage2Attempts, 2, 'Stage 2 should retry once after Zod validation failure');
  assert.equal(stage3Calls, 2, 'Stage 3 should run critic + 1 revision pass when score < 8');
  assert.deepEqual(routedModels.pipeline_hooks, ['google/gemini-2.5-flash']);
  assert.deepEqual(routedModels.pipeline_script, ['openai/gpt-4.1', 'openai/gpt-4.1']);
  assert.deepEqual(routedModels.pipeline_critic, [
    'anthropic/claude-sonnet-4.5',
    'anthropic/claude-sonnet-4.5',
  ]);
  assert.equal(result.deliverable.critic.revised, true);
  assert.ok(result.deliverable.critic.score >= 8);
  assert.equal(
    findNeverSayViolations(result.deliverable, DEFAULT_BRAND_BRAIN.neverSayWords).length,
    0,
    'Final revised deliverable must contain zero never-say words'
  );
  assert.ok(progressLog.some((p) => p.startsWith('hooks:')));
  assert.ok(progressLog.some((p) => p.startsWith('script:')));
  assert.ok(progressLog.some((p) => p.startsWith('critic:')));
});

test('normalizeOpenRouterModelId migrates retired slugs and presets exclude retired models', () => {
  assert.equal(
    normalizeOpenRouterModelId('anthropic/claude-sonnet-4', DEFAULT_PREMIUM_MODEL),
    'anthropic/claude-sonnet-4.5'
  );
  assert.equal(
    normalizeOpenRouterModelId('anthropic/claude-3.5-haiku', DEFAULT_FAST_MODEL),
    'anthropic/claude-haiku-4.5'
  );
  assert.equal(
    normalizeOpenRouterModelId('', DEFAULT_PREMIUM_MODEL),
    DEFAULT_PREMIUM_MODEL
  );
  assert.equal(
    normalizeOpenRouterModelId('openai/gpt-4.1', DEFAULT_PREMIUM_MODEL),
    'openai/gpt-4.1'
  );

  for (const preset of [...MODEL_PRESETS.fast, ...MODEL_PRESETS.premium]) {
    assert.equal(
      RETIRED_MODEL_MIGRATIONS[preset],
      undefined,
      `Preset "${preset}" must not be a retired model slug`
    );
  }
});

test('buildAdImagePrompt and buildAdVideoPrompt compile clean branded prompts and strip fact-check markers', () => {
  const sampleDeliverable = DeliverableSchema.parse({
    contentPillar: 'Jobsite Proof & Durability',
    funnelStage: 'conversion',
    hook: 'Stop losing hours to off-ratio pours [NEEDS FACT CHECK].',
    script: [
      {
        timestamp: '0:00-0:03',
        visual: 'Close-up on dual analog gauges holding steady on wood-frame jobsite.',
        voiceover: 'Check your gauges before your crew loses a morning.',
        onScreenText: 'BUILT FOR THE JOBSITE',
      },
    ],
    caption: 'Heavy-gauge steel roll frame built for daily spray foam crews.',
    hashtags: ['#RFEFoamEquipment', '#SprayFoam'],
    cta: 'See the full rig lineup at rfefoamequipment.com.',
    visualDirection: 'Signal Red and Industrial Gold accents on deep charcoal framing.',
    hookVariations: [
      { hook: 'Stop losing hours to off-ratio pours.', angle: 'pain point' },
    ],
    critic: { score: 9, revised: false, notes: 'On brand.' },
  });

  const imgPrompt = buildAdImagePrompt({
    deliverable: sampleDeliverable,
    brandBrain: DEFAULT_BRAND_BRAIN,
    contentType: 'ad',
    aspectRatio: '1:1',
    includeBrandAssets: true,
    customNotes: 'Golden hour natural lighting',
  });

  assert.match(imgPrompt, /RFE Foam Equipment/);
  assert.match(imgPrompt, /BUILT FOR THE JOBSITE/);
  assert.match(imgPrompt, /rfefoamequipment\.com/);
  assert.match(imgPrompt, /Golden hour natural lighting/);
  assert.ok(!imgPrompt.includes('[NEEDS FACT CHECK]'));

  const vidPrompt = buildAdVideoPrompt({
    deliverable: sampleDeliverable,
    brandBrain: DEFAULT_BRAND_BRAIN,
    contentType: 'reel',
    aspectRatio: '9:16',
    duration: '5s',
    includeBrandAssets: true,
    animateFromImage: true,
  });

  assert.match(vidPrompt, /Animate the provided RFE Foam Equipment static ad frame/);
  assert.match(vidPrompt, /5s 9:16/);
  assert.ok(!vidPrompt.includes('[NEEDS FACT CHECK]'));

  const parsedAsset = GeneratedMediaAssetSchema.parse({
    id: 'ad-img-123.png',
    kind: 'image',
    url: '/api/media/asset/ad-img-123.png',
    mimeType: 'image/png',
    modelUsed: 'gemini-nano-banana-2.1',
    aspectRatio: '1:1',
    resolution: '1K',
    prompt: imgPrompt,
    createdAt: new Date().toISOString(),
  });
  assert.equal(parsedAsset.kind, 'image');
});
