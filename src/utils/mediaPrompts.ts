import type { BrandBrain, ContentType, Deliverable } from '../schemas/brandPilot';

export type AdImageAspectRatio = '1:1' | '3:4' | '9:16' | '16:9';
export type AdImageSize = '1K' | '2K';
export type AdVideoAspectRatio = '9:16' | '16:9';
export type AdVideoDuration = '5s' | '8s' | '10s';
export type AdVideoResolution = '720p' | '1080p';

export interface BuildAdImagePromptInput {
  deliverable: Deliverable;
  brandBrain: BrandBrain;
  contentType: ContentType;
  aspectRatio: AdImageAspectRatio;
  includeBrandAssets: boolean;
  customNotes?: string;
}

export interface BuildAdVideoPromptInput {
  deliverable: Deliverable;
  brandBrain: BrandBrain;
  contentType: ContentType;
  aspectRatio: AdVideoAspectRatio;
  duration: AdVideoDuration;
  includeBrandAssets: boolean;
  animateFromImage?: boolean;
  customNotes?: string;
}

function cleanMarketingCopy(text: string): string {
  return text
    .replace(/\[NEEDS FACT CHECK\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickPrimaryHeadline(deliverable: Deliverable): string {
  const firstBeatText = deliverable.script[0]?.onScreenText?.trim();
  if (firstBeatText && firstBeatText.length >= 6 && firstBeatText.length <= 72) {
    return cleanMarketingCopy(firstBeatText);
  }
  const hook = cleanMarketingCopy(deliverable.hook);
  return hook.length > 78 ? `${hook.slice(0, 75).trim()}...` : hook;
}

/**
 * Compiles a structured Deliverable + Brand Brain into a production-ready
 * static ad image prompt for Gemini image models.
 */
export function buildAdImagePrompt(input: BuildAdImagePromptInput): string {
  const { deliverable, brandBrain, contentType, aspectRatio, includeBrandAssets, customNotes } =
    input;

  const headline = pickPrimaryHeadline(deliverable);
  const cta = cleanMarketingCopy(deliverable.cta);
  const visualDir = cleanMarketingCopy(deliverable.visualDirection);
  const primaryVisual = cleanMarketingCopy(
    deliverable.script[0]?.visual || deliverable.visualDirection
  );

  const formatLabel =
    contentType === 'reel'
      ? 'high-impact vertical Instagram Reel cover / paid social creative'
      : contentType === 'ad'
      ? 'high-converting paid social media static advertisement'
      : 'editorial social media carousel hero slide';

  const lines: string[] = [
    `Create a polished, agency-grade ${formatLabel} (${aspectRatio} composition) for ${brandBrain.name}.`,
    `Primary scene: ${primaryVisual}`,
    `Art direction & brand palette: ${cleanMarketingCopy(brandBrain.visualStyle)}. ${visualDir}`,
    `On-image typography (keep crisp, clean, spell-checked, high-contrast, minimal clutter):`,
    `- Bold headline: "${headline}"`,
    `- Clean footer call-to-action bar: "${cta}"`,
  ];

  if (includeBrandAssets) {
    lines.push(
      `Brand reference instructions: Faithfully incorporate the exact industrial spray foam proportioner equipment look and the official ${brandBrain.name} logo emblem/wordmark from the attached reference images so the equipment and branding look authentic and consistent.`
    );
  }

  lines.push(
    'Photography & finishing: Authentic commercial photography lighting, sharp focus on the hero subject, balanced negative space behind typography so every word is effortlessly legible, no gibberish text, no watermarks, no distorted gauges or hands.'
  );

  if (customNotes && customNotes.trim()) {
    lines.push(`Additional creative direction: ${customNotes.trim()}`);
  }

  return lines.join('\n\n');
}

/**
 * Compiles a structured Deliverable + Brand Brain into a cinematic short-form
 * video ad prompt for Gemini Omni Flash (gemini-omni-1.2-flash).
 */
export function buildAdVideoPrompt(input: BuildAdVideoPromptInput): string {
  const {
    deliverable,
    brandBrain,
    aspectRatio,
    duration,
    includeBrandAssets,
    animateFromImage,
    customNotes,
  } = input;

  const beatSummary = deliverable.script
    .slice(0, 4)
    .map((beat, idx) => {
      const visual = cleanMarketingCopy(beat.visual);
      const voice = cleanMarketingCopy(beat.voiceover);
      return `Shot ${idx + 1} (${beat.timestamp}): ${visual}${
        voice ? ` — Narrative beat: ${voice}` : ''
      }`;
    })
    .join('\n');

  const lines: string[] = [];

  if (animateFromImage) {
    lines.push(
      `Animate the provided ${brandBrain.name} static ad frame into a dynamic, commercial-grade ${duration} ${aspectRatio} video ad.`
    );
    lines.push(
      `Preserve the hero subject, brand typography legibility, and color grading from the starting frame while adding realistic cinematic camera push-in, subtle jobsite atmosphere, crisp mechanical details, and smooth professional motion.`
    );
  } else {
    lines.push(
      `Produce a commercial-grade ${duration} ${aspectRatio} social video advertisement for ${brandBrain.name}.`
    );
    if (includeBrandAssets) {
      lines.push(
        `Use the attached reference images to accurately depict the real ${brandBrain.name} equipment and brand visual identity.`
      );
    }
  }

  lines.push(`Creative hook & energy: ${cleanMarketingCopy(deliverable.hook)}`);
  lines.push(`Shot progression:\n${beatSummary}`);
  lines.push(
    `Visual style & cinematography: ${cleanMarketingCopy(deliverable.visualDirection)}. Brand look: ${cleanMarketingCopy(brandBrain.visualStyle)}.`
  );
  lines.push(
    `Audio & pacing: Naturalistic commercial sound design matching the scene, steady handheld-cinema realism, crisp lighting, clean closing beat reinforcing "${cleanMarketingCopy(deliverable.cta)}".`
  );

  if (customNotes && customNotes.trim()) {
    lines.push(`Additional direction: ${customNotes.trim()}`);
  }

  return lines.join('\n\n');
}

export function defaultAspectForContentType(
  contentType: ContentType,
  kind: 'image' | 'video'
): AdImageAspectRatio | AdVideoAspectRatio {
  if (kind === 'video') {
    return contentType === 'reel' ? '9:16' : '16:9';
  }
  if (contentType === 'reel') return '9:16';
  if (contentType === 'caption') return '3:4';
  return '1:1';
}
