import {
  CONTENT_TYPE_LABELS,
  type BrandBrain,
  type ContentType,
  type Deliverable,
  type DraftDeliverable,
  type FunnelStage,
  type HookStageOutput,
} from '../schemas/brandPilot';
import type { RetrievedChunk } from './retrieval';

export function buildBrandBrainMarkdown(brand: BrandBrain): string {
  const pillarsMd =
    brand.contentPillars.length > 0
      ? brand.contentPillars.map((p) => `- **${p.name}**: ${p.description}`).join('\n')
      : '- General Brand Education';

  return `## BRAND BRAIN
### Brand Name
${brand.name}

### Mission
${brand.mission}

### Positioning Statement
${brand.positioningStatement}

### Audience Persona
${brand.audiencePersona}

### Tone Adjectives (MUST embody)
${brand.toneAdjectives.length ? brand.toneAdjectives.join(', ') : 'Clear, direct'}

### NEVER-SAY WORDS (STRICT ZERO TOLERANCE)
${brand.neverSayWords.length ? brand.neverSayWords.join(', ') : 'None specified'}

### Product Truth Sheet (ONLY verified product facts)
${brand.productTruthSheet}

### Content Pillars
${pillarsMd}

### Visual Style
${brand.visualStyle}

### Gold-Standard Examples
${brand.goldStandardExamples}`;
}

export function buildRetrievedKnowledgeSection(chunks: RetrievedChunk[]): string {
  if (!chunks.length) {
    return `## RETRIEVED COMPANY KNOWLEDGE\nNo additional knowledge base documents matched this topic. Rely strictly on the Brand Brain Product Truth Sheet and output [NEEDS FACT CHECK] for any missing facts.`;
  }

  const formatted = chunks
    .map(
      (chunk, idx) =>
        `### Source ${idx + 1}: ${chunk.filename}\n${chunk.text}`
    )
    .join('\n\n');

  return `## RETRIEVED COMPANY KNOWLEDGE\n${formatted}`;
}

export function buildSharedSystemPrompt(
  brand: BrandBrain,
  chunks: RetrievedChunk[]
): string {
  return `You are BrandPilot, a strict, on-brand marketing strategist and copywriter for ${brand.name}.

${buildBrandBrainMarkdown(brand)}

${buildRetrievedKnowledgeSection(chunks)}

## NON-NEGOTIABLE GUARDRAILS
1. STRICT GROUNDING: Never invent statistics, metrics, certifications, warranty durations, prices, or customer testimonials. If a specific fact is needed but missing from the Brand Brain or Retrieved Company Knowledge, write [NEEDS FACT CHECK] in place of the claim.
2. ZERO NEVER-SAY WORDS: Never output any word or phrase listed under NEVER-SAY WORDS (case-insensitive, including plural/hyphenated variants).
3. VOICE & PACING: Write short, spoken sentences. For Reels, the hook MUST land within the first 2 seconds (0:00–0:02).
4. FOCUS: Stick to one core idea per deliverable and end with a single clear CTA.
5. OUTPUT FORMAT: Return ONLY valid JSON matching the exact schema requested in the user prompt. No commentary outside the JSON object.`;
}

export function buildStage1HooksPrompt(params: {
  topic: string;
  contentType: ContentType;
  funnelStage: FunnelStage;
  previousDeliverable?: Deliverable;
}): string {
  const typeLabel = CONTENT_TYPE_LABELS[params.contentType];
  const refinementContext = params.previousDeliverable
    ? `\n\nPREVIOUS DELIVERABLE CONTEXT (this is a follow-up refinement request in an active thread):\nPrevious winning hook: "${params.previousDeliverable.hook}"\nPrevious CTA: "${params.previousDeliverable.cta}"\nApply the user's new instruction below while staying strictly locked to the Brand Brain.`
    : '';

  return `STAGE 1 — HOOK BRAINSTORMING
Deliverable Type: ${typeLabel}
Funnel Stage: ${params.funnelStage}
User Request / Topic: ${params.topic}${refinementContext}

Generate exactly 5 distinct hook variations covering these 5 exact angles:
1. curiosity
2. pain point
3. contrarian
4. social proof
5. direct offer

Then choose the single strongest hook for the "${params.funnelStage}" funnel stage (must land within 2 seconds if spoken).

Return STRICT JSON matching this exact structure:
{
  "hookVariations": [
    { "hook": "string", "angle": "curiosity" },
    { "hook": "string", "angle": "pain point" },
    { "hook": "string", "angle": "contrarian" },
    { "hook": "string", "angle": "social proof" },
    { "hook": "string", "angle": "direct offer" }
  ],
  "winningHook": "string (must match one of the 5 hooks above)",
  "winningAngle": "string",
  "rationale": "1 concise sentence explaining why this hook wins for ${params.funnelStage}"
}`;
}

export function buildStage2ScriptPrompt(params: {
  topic: string;
  contentType: ContentType;
  funnelStage: FunnelStage;
  hooksResult: HookStageOutput;
  previousDeliverable?: Deliverable;
  retryError?: string;
}): string {
  const typeLabel = CONTENT_TYPE_LABELS[params.contentType];
  const typeGuidance =
    params.contentType === 'reel'
      ? 'Structure `script` as a 20–35 second Instagram Reel beat sheet with timestamps starting at "0:00-0:02" (the winning hook), followed by 3–5 punchy beats with visual direction, spoken voiceover, and crisp on-screen text.'
      : params.contentType === 'ad'
      ? 'Structure `script` as modular paid social ad frames/blocks (e.g., "Frame 1 (0:00-0:02)", "Frame 2 (Problem)", "Frame 3 (Proof)", "Frame 4 (CTA)") with visual direction, primary copy/voiceover, and headline overlay in onScreenText.'
      : 'Structure `script` as carousel/caption beats (e.g., "Slide 1 (Hook)", "Slide 2", "Slide 3", "Slide 4 (CTA)") with visual cue, slide body/voiceover, and short bold onScreenText, plus a polished full social caption.';

  const refinementBlock = params.previousDeliverable
    ? `\n\nPREVIOUS DELIVERABLE TO REFINE:\n${JSON.stringify(
        {
          hook: params.previousDeliverable.hook,
          script: params.previousDeliverable.script,
          caption: params.previousDeliverable.caption,
          cta: params.previousDeliverable.cta,
        },
        null,
        2
      )}\nApply the user's follow-up instruction precisely while keeping all Brand Brain rules intact.`
    : '';

  const retryBlock = params.retryError
    ? `\n\nPREVIOUS ATTEMPT FAILED VALIDATION. FIX THIS EXACT ERROR AND RETURN VALID JSON ONLY:\n${params.retryError}`
    : '';

  return `STAGE 2 — FULL DELIVERABLE GENERATION
Deliverable Type: ${typeLabel}
Funnel Stage: ${params.funnelStage}
User Request / Topic: ${params.topic}
Winning Hook from Stage 1: "${params.hooksResult.winningHook}" (${params.hooksResult.winningAngle})
All 5 Stage 1 Hook Variations:
${JSON.stringify(params.hooksResult.hookVariations, null, 2)}

${typeGuidance}${refinementBlock}${retryBlock}

Return ONLY valid JSON matching this exact schema (no markdown fences, no extra keys):
{
  "contentPillar": "string (choose the closest matching Content Pillar name from Brand Brain)",
  "funnelStage": "${params.funnelStage}",
  "hook": "string (use the winning hook from Stage 1)",
  "script": [
    {
      "timestamp": "string",
      "visual": "string",
      "voiceover": "string",
      "onScreenText": "string"
    }
  ],
  "caption": "string (ready-to-post caption matching brand tone with one clear CTA)",
  "hashtags": ["#tag1", "#tag2"],
  "cta": "string (single clear call to action)",
  "visualDirection": "string (camera, lighting, color palette & editing direction aligned to Visual Style)",
  "hookVariations": [
    { "hook": "string", "angle": "string" }
  ]
}`;
}

export function buildStage3CriticPrompt(params: {
  draft: DraftDeliverable;
  contentType: ContentType;
  funnelStage: FunnelStage;
}): string {
  return `STAGE 3 — BRAND CRITIC REVIEW
Review the draft below strictly against the Brand Brain and guardrails.

Deliverable Type: ${CONTENT_TYPE_LABELS[params.contentType]}
Target Funnel Stage: ${params.funnelStage}

DRAFT JSON:
${JSON.stringify(params.draft, null, 2)}

Score the draft from 1 to 10 across these 5 criteria:
1. Tone consistency with Brand Brain adjectives (short spoken sentences, no generic fluff).
2. Zero NEVER-SAY WORDS present anywhere in hook, script, caption, CTA, or hookVariations.
3. 2-second hook strength (punchy, specific, immediately grabs the target persona).
4. Strict factual grounding ([NEEDS FACT CHECK] used instead of invented stats/claims/testimonials).
5. One core idea and one single clear CTA.

Be honest and strict. Give a score < 8 if any never-say word appears, if any unverified stat is invented, or if the hook/CTA is weak.

Return ONLY valid JSON:
{
  "score": 8,
  "notes": "2 concise sentences explaining strengths and any specific issues found.",
  "violations": ["optional list of exact violations to fix if score < 8"]
}`;
}

export function buildStage3RevisionPrompt(params: {
  draft: DraftDeliverable;
  criticScore: number;
  criticNotes: string;
  violations: string[];
  funnelStage: FunnelStage;
}): string {
  return `STAGE 3B — AUTOMATIC REVISION PASS
The Brand Critic scored the draft ${params.criticScore}/10 (below the 8/10 threshold).
Critic Notes: ${params.criticNotes}
Specific Violations to Fix: ${params.violations.length ? params.violations.join('; ') : 'Sharpen hook, tone, and grounding.'}

ORIGINAL DRAFT JSON:
${JSON.stringify(params.draft, null, 2)}

Revise the deliverable to fix every issue above while preserving the exact JSON schema, funnelStage "${params.funnelStage}", and all 5 hookVariations. Ensure zero NEVER-SAY WORDS and replace any unverified claim with [NEEDS FACT CHECK].

Return ONLY valid JSON matching the draft schema (without the "critic" key):
{
  "contentPillar": "string",
  "funnelStage": "${params.funnelStage}",
  "hook": "string",
  "script": [
    {
      "timestamp": "string",
      "visual": "string",
      "voiceover": "string",
      "onScreenText": "string"
    }
  ],
  "caption": "string",
  "hashtags": ["string"],
  "cta": "string",
  "visualDirection": "string",
  "hookVariations": [
    { "hook": "string", "angle": "string" }
  ]
}`;
}
