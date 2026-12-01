import type { AppSettings, BrandBrain, ContentType, FunnelStage, KnowledgeDoc } from '../schemas/brandPilot';

export const BRAND_REFERENCE_ASSETS = [
  {
    id: 'rfe-logo',
    label: 'Primary Brand Lockup',
    src: '/assets/aistudio/Gemini_Generated_Image_a3tfyqa3tfyqa3tf_f912190e.jpg',
    alt: 'RFE Foam Equipment logo with red parallelogram emblem and gold wordmark on charcoal background',
  },
  {
    id: 'rfe-jobsite-ad',
    label: 'Jobsite Campaign Reference',
    src: '/assets/aistudio/rfeadd_6a697f27.jpg',
    alt: 'RFE Foam Equipment proportioner unit on a wood-frame construction jobsite',
  },
];

export const DEFAULT_BRAND_BRAIN: BrandBrain = {
  id: 'primary',
  name: 'RFE Foam Equipment',
  mission:
    'Equip commercial and residential spray foam contractors with rugged, high-efficiency proportioners and multi-component spray systems built to survive real jobsites without downtime.',
  toneAdjectives: [
    'Direct',
    'Jobsite-tested',
    'Confident',
    'Technical-plainspoken',
    'No-fluff',
  ],
  neverSayWords: [
    'game-changer',
    'revolutionary',
    'synergy',
    'unlock',
    'delve',
    'cheap',
    'magic',
    'cutting-edge',
  ],
  positioningStatement:
    'For insulation contractors and wood-frame builders who lose thousands when finicky rigs stall mid-pour, RFE Foam Equipment builds heavy-duty multi-component proportioners engineered for indoor and outdoor jobsite durability.',
  audiencePersona:
    'Spray foam business owners, lead rig operators, and residential/commercial insulation contractors (ages 28–55) managing 1–6 spray rigs. They care about consistent ratio balance, fast heat-up, easy field serviceability, and finishing wood-frame jobs on schedule.',
  productTruthSheet:
    '- Product focus: RFE multi-component spray foam proportioners & mobile jobsite rigs\n- Core engineering strengths: Heavy-gauge steel protective roll frame, dual analog pressure gauges for instant visual verification, industrial castors for rough subfloors, weather-resistant enclosure for indoor and outdoor durability\n- Primary applications: Wood-frame residential construction, pole barns, commercial attic & wall cavity spray polyurethane foam (SPF) insulation\n- Website & primary destination: www.rfefoamequipment.com\n- Note: Never invent PSI ratings, GPM output numbers, warranty lengths, or customer ROI stats unless explicitly listed in Knowledge Base.',
  contentPillars: [
    {
      name: 'Jobsite Proof & Durability',
      description:
        'Real wood-frame construction environments showing RFE proportioners running steady under dust, heat, and tight schedules.',
    },
    {
      name: 'Contractor Economics & Uptime',
      description:
        'Practical breakdowns of how ratio stability, heated hose reliability, and fast field maintenance protect crew margins.',
    },
    {
      name: 'Spray Technique & Rig Setup',
      description:
        'Actionable 20–35 second tips for spraying stud bays cleanly, checking dual gauges, and avoiding off-ratio waste.',
    },
  ],
  visualStyle:
    'Colors: Signal Red (#D91E26), Industrial Gold (#D4AF37), Machine Steel Blue (#1E6091), Deep Charcoal (#131314). Fonts: Bold geometric industrial sans headlines, crisp technical body. Editing vibe: Fast 1.5–2.5s jobsite B-roll cuts, raw sprayer sound design, tight close-ups on pressure gauges and foam expansion inside wood stud cavities, bold high-contrast white/gold on-screen captions.',
  goldStandardExamples:
    'Example Headline: "BUILT FOR THE JOBSITE. DESIGNED FOR WOOD FRAME CONSTRUCTION."\nExample Reel Hook: "If your rig drops pressure halfway through a wood-frame pour, you are not losing minutes—you are paying a crew to stand around."\nExample CTA: "See the full rig lineup at rfefoamequipment.com."',
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_KNOWLEDGE_DOCS: KnowledgeDoc[] = [
  {
    id: 'doc-rfe-spec-overview',
    driveFileId: '',
    filename: 'RFE_Jobsite_Rig_Overview.md',
    mimeType: 'text/markdown',
    extractedText: `RFE Foam Equipment — Jobsite Proportioner Overview

Built for Wood-Frame Construction & Insulation Crews:
- Maximum outdoor & indoor durability with protective tubular steel roll frame and heavy-duty locking casters that roll cleanly over OSB subfloors and framing debris.
- High-efficiency multi-component systems engineered for consistent A/B side pressure monitoring via front-mounted dual analog gauges.
- Clear, gloved-hand accessible control console with dedicated pressure controls and prominent emergency stop switch.
- Optimized for open-cell and closed-cell insulation passes on wood-frame residential builds, barndominiums, and commercial retrofits.
- Brand tagline: "Innovative Equipment Solutions — Choose the Industry Standard."
- Official website: www.rfefoamequipment.com`,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'doc-contractor-objections',
    driveFileId: '',
    filename: 'Contractor_Objections_and_Messaging.md',
    mimeType: 'text/markdown',
    extractedText: `Common Spray Foam Contractor Objections & Approved Talking Points:

1. "My current proportioner works fine—why switch?"
   - Response angle: Focus on unplanned downtime cost on multi-crew jobsites, hose heat consistency during cold morning startups, and front-panel gauge readability so operators catch pressure drift before spraying off-ratio foam.

2. "Can the rig handle rough residential wood-frame sites?"
   - Response angle: Highlight the protective steel perimeter frame, compact footprint that clears standard framed doorways, and sealed electrical cabinet designed for dusty framing sites and outdoor trailer setups.

3. "How do I spec the right machine for my crew?"
   - Approved CTA: Direct contractors to request a rig spec consultation at www.rfefoamequipment.com. Do not fabricate financing rates or exact lead times.`,
    createdAt: new Date().toISOString(),
  },
];

export const DEFAULT_GAS_URL =
  'https://script.google.com/macros/s/AKfycbylsdkYyBchWRSoY0ZtfGBooM-0ZdM-UtbglN1aeaSJ-KYoLdz9r2FHQU7n5VrBhfKz/exec';

export const DEFAULT_FAST_MODEL = 'google/gemini-2.5-flash';
export const DEFAULT_PREMIUM_MODEL = 'anthropic/claude-sonnet-4.5';
export const DEFAULT_IMAGE_MODEL = 'google/gemini-nano-banana-2.1';
export const DEFAULT_VIDEO_MODEL = 'google/gemini-omni-1.2-flash';

export const IMAGE_MODEL_OPTIONS = [
  {
    id: 'google/gemini-nano-banana-2.1',
    label: 'Nano Banana 2.1 (Pro · 1K/2K)',
    description: 'Best ad typography & product accuracy',
  },
  {
    id: 'google/gemini-3.1-flash-lite-image',
    label: 'Nano Banana 2 Lite (Fast)',
    description: 'Fast ad concept variations',
  },
  {
    id: 'google/gemini-3-pro-image',
    label: 'Gemini 3 Pro Image (1K/2K)',
    description: 'High-contrast commercial graphic design & layout',
  },
  {
    id: 'google/gemini-2.5-flash-image',
    label: 'Gemini 2.5 Flash Image',
    description: 'Fast, economical ad visual drafts',
  },
] as const;

export const VIDEO_MODEL_OPTIONS = [
  {
    id: 'google/gemini-omni-1.2-flash',
    label: 'Gemini Omni 1.2 Flash (Video + Audio)',
    description: 'Fast text-to-video & image-to-video ad clips with synced audio',
  },
  {
    id: 'google/veo-3.1-fast',
    label: 'Google Veo 3.1 Fast (Cinematic)',
    description: 'High-fidelity commercial motion & lighting (6s/8s)',
  },
  {
    id: 'x-ai/grok-imagine-video-1.5-lite',
    label: 'Grok Imagine Video 1.5 Lite',
    description: 'Rapid social video ad drafts with audio',
  },
  {
    id: 'alibaba/wan-3.0-prime',
    label: 'Alibaba Wan 3.0 Prime',
    description: 'Smooth camera motion & product shots',
  },
  {
    id: 'bytedance/seedance-2.5-flash',
    label: 'Seedance 2.5 Flash (720p)',
    description: 'Economical quick motion concepts',
  },
] as const;

/**
 * Automatically migrates retired or renamed OpenRouter slugs that now return HTTP 404
 * to their active live replacements so existing saved settings keep working.
 */
export const RETIRED_MODEL_MIGRATIONS: Record<string, string> = {
  'anthropic/claude-sonnet-4': 'anthropic/claude-sonnet-4.5',
  'anthropic/claude-3.7-sonnet': 'anthropic/claude-sonnet-4.5',
  'anthropic/claude-3.5-sonnet': 'anthropic/claude-sonnet-4.5',
  'anthropic/claude-3.5-haiku': 'anthropic/claude-haiku-4.5',
  'google/gemini-2.0-flash-001': 'google/gemini-2.5-flash',
  'gemini-omni-1.2-flash': 'google/gemini-omni-1.2-flash',
  'openai/gpt-5-image': 'google/gemini-3-pro-image',
  'openai/gpt-5-image-mini': 'google/gemini-3.1-flash-lite-image',
};

export function normalizeOpenRouterModelId(
  modelId: string | undefined,
  fallback: string
): string {
  const trimmed = (modelId || '').trim();
  if (!trimmed) return fallback;
  return RETIRED_MODEL_MIGRATIONS[trimmed] ?? trimmed;
}

export const DEFAULT_SETTINGS: AppSettings = {
  gasUrl: DEFAULT_GAS_URL,
  aiGateway: 'server',
  fastModel: DEFAULT_FAST_MODEL,
  premiumModel: DEFAULT_PREMIUM_MODEL,
  criticModel: DEFAULT_PREMIUM_MODEL,
  imageModel: DEFAULT_IMAGE_MODEL,
  videoModel: DEFAULT_VIDEO_MODEL,
};

export const MODEL_PRESETS = {
  fast: [
    'google/gemini-2.5-flash',
    'openai/gpt-4.1-mini',
    'anthropic/claude-haiku-4.5',
    'google/gemini-2.5-flash-lite',
    'deepseek/deepseek-chat-v3-0324',
    'meta-llama/llama-4-maverick',
  ],
  premium: [
    'anthropic/claude-sonnet-4.5',
    'anthropic/claude-sonnet-4.6',
    'openai/gpt-4.1',
    'openai/gpt-5',
    'google/gemini-2.5-pro',
    'anthropic/claude-opus-4.5',
  ],
};

export interface StarterPrompt {
  id: string;
  label: string;
  prompt: string;
  contentType: ContentType;
  funnelStage: FunnelStage;
}

export const STARTER_PROMPTS: StarterPrompt[] = [
  {
    id: 'starter-reel',
    label: 'Reel Script · Awareness',
    prompt:
      'Why off-ratio pressure drops ruin wood-frame insulation schedules—and how a jobsite-built RFE proportioner keeps crews spraying.',
    contentType: 'reel',
    funnelStage: 'awareness',
  },
  {
    id: 'starter-ad',
    label: 'Ad Copy · Conversion',
    prompt:
      'Paid Instagram & Facebook ad targeting spray foam rig owners upgrading their equipment for residential wood-frame builds.',
    contentType: 'ad',
    funnelStage: 'conversion',
  },
  {
    id: 'starter-caption',
    label: 'Caption Set · Consideration',
    prompt:
      'Carousel post breaking down 3 jobsite durability details contractors check before buying a multi-component foam proportioner.',
    contentType: 'caption',
    funnelStage: 'consideration',
  },
];
