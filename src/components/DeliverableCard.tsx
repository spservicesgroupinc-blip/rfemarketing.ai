import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import {
  CONTENT_TYPE_LABELS,
  FUNNEL_STAGE_LABELS,
  type AppSettings,
  type BrandBrain,
  type ContentType,
  type Deliverable,
  type GeneratedMediaAsset,
} from '../schemas/brandPilot';
import { AdCreativeStudio } from './AdCreativeStudio';

interface DeliverableCardProps {
  deliverable: Deliverable;
  contentType: ContentType;
  brandBrain: BrandBrain;
  settings: AppSettings;
  mediaAssets?: GeneratedMediaAsset[];
  modelUsed?: string;
  rating?: 'up' | 'down';
  retrievedSources?: string[];
  onRate: (rating: 'up' | 'down') => void;
  onAddMediaAsset: (asset: GeneratedMediaAsset) => void;
  onRemoveMediaAsset: (assetId: string) => void;
}

function renderWithFactCheckHighlight(text: string): React.ReactNode {
  const parts = text.split(/(\[NEEDS FACT CHECK\])/g);
  return parts.map((part, idx) =>
    part === '[NEEDS FACT CHECK]' ? (
      <span
        key={idx}
        className="font-mono text-[12px] text-[#FDE293] underline decoration-[#FDE293]/50 underline-offset-2"
      >
        [NEEDS FACT CHECK]
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function formatDeliverableAsMarkdown(d: Deliverable, contentType: ContentType): string {
  const beats = d.script
    .map(
      (b) =>
        `[${b.timestamp}]\nVisual: ${b.visual}\nVoiceover: ${b.voiceover}\nOn-Screen: ${b.onScreenText}`
    )
    .join('\n\n');

  return `# ${CONTENT_TYPE_LABELS[contentType]} — ${d.contentPillar} (${FUNNEL_STAGE_LABELS[d.funnelStage]})

## Winning Hook
${d.hook}

## Script / Beats
${beats}

## Caption
${d.caption}

${d.hashtags.join(' ')}

## CTA
${d.cta}

## Visual Direction
${d.visualDirection}

## Brand Critic (${d.critic.score}/10${d.critic.revised ? ' · Auto-Revised' : ''})
${d.critic.notes}`;
}

export const DeliverableCard: React.FC<DeliverableCardProps> = ({
  deliverable,
  contentType,
  brandBrain,
  settings,
  mediaAssets = [],
  modelUsed,
  rating,
  retrievedSources,
  onRate,
  onAddMediaAsset,
  onRemoveMediaAsset,
}) => {
  const [hooksOpen, setHooksOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  const scoreTone =
    deliverable.critic.score >= 8
      ? 'text-[#81C995]'
      : deliverable.critic.score >= 6
      ? 'text-[#FDE293]'
      : 'text-[#F28B82]';

  return (
    <article className="w-full rounded-2xl bg-[#1E1F20] border border-white/[0.08] overflow-hidden">
      {/* Unboxed quiet metadata header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-white/[0.07]">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#9AA0A6]">
          <span className="font-medium text-[#E3E3E3]">
            {CONTENT_TYPE_LABELS[contentType]}
          </span>
          <span aria-hidden="true">·</span>
          <span>{deliverable.contentPillar}</span>
          <span aria-hidden="true">·</span>
          <span>{FUNNEL_STAGE_LABELS[deliverable.funnelStage]}</span>
          <span aria-hidden="true">·</span>
          <span className={`font-mono tabular-nums font-medium ${scoreTone}`}>
            Critic {deliverable.critic.score}/10
          </span>
          {deliverable.critic.revised && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#FDE293]">Auto-revised</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              copyText('all', formatDeliverableAsMarkdown(deliverable, contentType))
            }
            aria-label="Copy full deliverable"
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-[#C4C7C5] hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedId === 'all' ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#81C995]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy all</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onRate('up')}
            aria-label="Rate deliverable helpful"
            aria-pressed={rating === 'up'}
            className={`flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/[0.08] transition-colors cursor-pointer ${
              rating === 'up' ? 'text-[#E2B74B]' : 'text-[#9AA0A6]'
            }`}
          >
            <ThumbsUp className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onRate('down')}
            aria-label="Rate deliverable needs improvement"
            aria-pressed={rating === 'down'}
            className={`flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/[0.08] transition-colors cursor-pointer ${
              rating === 'down' ? 'text-[#F28B82]' : 'text-[#9AA0A6]'
            }`}
          >
            <ThumbsDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Winning Hook */}
      <section className="px-6 py-5 border-b border-white/[0.07]">
        <div className="flex items-center justify-between gap-4 mb-2">
          <h3 className="text-xs font-medium text-[#9AA0A6]">Winning Hook</h3>
          <button
            type="button"
            onClick={() => copyText('hook', deliverable.hook)}
            aria-label="Copy winning hook"
            className="flex items-center gap-1 text-xs text-[#9AA0A6] hover:text-[#E3E3E3] transition-colors cursor-pointer"
          >
            {copiedId === 'hook' ? (
              <Check className="h-3.5 w-3.5 text-[#81C995]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedId === 'hook' ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
        <p className="text-lg font-medium text-white leading-snug">
          “{renderWithFactCheckHighlight(deliverable.hook)}”
        </p>

        {deliverable.hookVariations.length > 0 && (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setHooksOpen((v) => !v)}
              aria-expanded={hooksOpen}
              className="flex items-center gap-1.5 text-xs text-[#E2B74B] hover:text-[#F0CA67] transition-colors cursor-pointer"
            >
              {hooksOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              <span>
                {hooksOpen
                  ? 'Hide hook variations'
                  : `View all ${deliverable.hookVariations.length} hook variations`}
              </span>
            </button>

            {hooksOpen && (
              <ul className="mt-3 divide-y divide-white/[0.06] border-t border-white/[0.06]">
                {deliverable.hookVariations.map((variation, idx) => (
                  <li
                    key={`${variation.angle}-${idx}`}
                    className="flex items-start justify-between gap-4 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-medium text-[#9AA0A6] capitalize">
                        {variation.angle}
                      </span>
                      <p className="mt-0.5 text-[#E3E3E3] leading-relaxed">
                        {renderWithFactCheckHighlight(variation.hook)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(`hv-${idx}`, variation.hook)}
                      aria-label={`Copy ${variation.angle} hook`}
                      className="shrink-0 mt-1 flex h-7 w-7 items-center justify-center rounded-md text-[#9AA0A6] hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
                    >
                      {copiedId === `hv-${idx}` ? (
                        <Check className="h-3.5 w-3.5 text-[#81C995]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Script / Beat Sheet */}
      <section className="px-6 py-5 border-b border-white/[0.07]">
        <h3 className="text-xs font-medium text-[#9AA0A6] mb-3">
          {contentType === 'reel'
            ? 'Reel Script & Beat Sheet'
            : contentType === 'ad'
            ? 'Ad Frame & Copy Breakdown'
            : 'Carousel & Slide Structure'}
        </h3>

        <div className="divide-y divide-white/[0.06]">
          {deliverable.script.map((beat, idx) => (
            <div
              key={`${beat.timestamp}-${idx}`}
              className="grid grid-cols-1 md:grid-cols-[112px_1fr] gap-3 py-3.5 first:pt-1 last:pb-1"
            >
              <div className="font-mono text-xs tabular-nums text-[#E2B74B] pt-0.5">
                {beat.timestamp}
              </div>
              <div className="space-y-2 text-sm leading-relaxed">
                <div>
                  <span className="text-xs text-[#9AA0A6] mr-2">Voiceover</span>
                  <span className="text-[#E3E3E3]">
                    {renderWithFactCheckHighlight(beat.voiceover)}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[13px] text-[#B8BDC2]">
                  <div>
                    <span className="block text-[11px] text-[#7E858C] mb-0.5">
                      Visual
                    </span>
                    {renderWithFactCheckHighlight(beat.visual)}
                  </div>
                  <div>
                    <span className="block text-[11px] text-[#7E858C] mb-0.5">
                      On-Screen Text
                    </span>
                    <span className="text-[#E3E3E3]">
                      {beat.onScreenText
                        ? renderWithFactCheckHighlight(beat.onScreenText)
                        : '—'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Caption & Hashtags */}
      <section className="px-6 py-5 border-b border-white/[0.07]">
        <div className="flex items-center justify-between gap-4 mb-2">
          <h3 className="text-xs font-medium text-[#9AA0A6]">Caption & Hashtags</h3>
          <button
            type="button"
            onClick={() =>
              copyText(
                'caption',
                `${deliverable.caption}\n\n${deliverable.hashtags.join(' ')}`.trim()
              )
            }
            aria-label="Copy caption and hashtags"
            className="flex items-center gap-1 text-xs text-[#9AA0A6] hover:text-[#E3E3E3] transition-colors cursor-pointer"
          >
            {copiedId === 'caption' ? (
              <Check className="h-3.5 w-3.5 text-[#81C995]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedId === 'caption' ? 'Copied' : 'Copy caption'}</span>
          </button>
        </div>

        <p className="text-sm text-[#E3E3E3] whitespace-pre-line leading-relaxed">
          {renderWithFactCheckHighlight(deliverable.caption)}
        </p>

        {deliverable.hashtags.length > 0 && (
          <p className="mt-3 text-xs text-[#E2B74B]/90 leading-relaxed">
            {deliverable.hashtags.join('  ')}
          </p>
        )}
      </section>

      {/* CTA & Visual Direction */}
      <section className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/[0.07] border-b border-white/[0.07]">
        <div className="px-6 py-4">
          <h3 className="text-xs font-medium text-[#9AA0A6] mb-1.5">Single CTA</h3>
          <p className="text-sm text-white leading-relaxed">
            {renderWithFactCheckHighlight(deliverable.cta)}
          </p>
        </div>
        <div className="px-6 py-4">
          <h3 className="text-xs font-medium text-[#9AA0A6] mb-1.5">
            Visual Direction
          </h3>
          <p className="text-sm text-[#C4C7C5] leading-relaxed">
            {renderWithFactCheckHighlight(deliverable.visualDirection)}
          </p>
        </div>
      </section>

      {/* Step 4: Produce Actual Ad Image & Video Creative */}
      <AdCreativeStudio
        deliverable={deliverable}
        contentType={contentType}
        brandBrain={brandBrain}
        settings={settings}
        mediaAssets={mediaAssets}
        onAddMediaAsset={onAddMediaAsset}
        onRemoveMediaAsset={onRemoveMediaAsset}
      />

      {/* Brand Critic Audit Footer */}
      <footer className="px-6 py-3.5 bg-[#191A1B] flex flex-col gap-1 text-xs text-[#9AA0A6]">
        <div className="leading-relaxed">
          <span className="font-medium text-[#C4C7C5]">Brand Critic: </span>
          {deliverable.critic.notes}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#7A8087]">
          {modelUsed && <span>Model: {modelUsed}</span>}
          {retrievedSources && retrievedSources.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>Knowledge sources: {retrievedSources.join(', ')}</span>
            </>
          )}
        </div>
      </footer>
    </article>
  );
};
