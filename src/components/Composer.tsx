import React, { useEffect, useRef } from 'react';
import { ArrowUp } from 'lucide-react';
import {
  CONTENT_TYPE_LABELS,
  FUNNEL_STAGE_LABELS,
  type ContentType,
  type FunnelStage,
} from '../schemas/brandPilot';

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  contentType: ContentType;
  onContentTypeChange: (type: ContentType) => void;
  funnelStage: FunnelStage;
  onFunnelStageChange: (stage: FunnelStage) => void;
  onSubmit: () => void;
  disabled: boolean;
  isFollowUp: boolean;
}

const CONTENT_TYPES: ContentType[] = ['reel', 'ad', 'caption'];
const FUNNEL_STAGES: FunnelStage[] = ['awareness', 'consideration', 'conversion'];

export const Composer: React.FC<ComposerProps> = ({
  value,
  onChange,
  contentType,
  onContentTypeChange,
  funnelStage,
  onFunnelStageChange,
  onSubmit,
  disabled,
  isFollowUp,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!disabled && value.trim()) {
        onSubmit();
      }
    }
  };

  return (
    <div className="w-full max-w-[800px] mx-auto px-4 pb-5 pt-2">
      <div className="rounded-[28px] bg-[#1E1F20] border border-white/[0.1] focus-within:border-[#E2B74B]/45 transition-colors px-4 pt-3.5 pb-3">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          aria-label="Prompt BrandPilot"
          placeholder={
            isFollowUp
              ? 'Refine this draft (e.g., "tighten to 20s" or "punchier hook")...'
              : 'Topic, product focus, or angle hint...'
          }
          className="w-full resize-none bg-transparent px-1.5 text-[15px] leading-relaxed text-[#E3E3E3] placeholder:text-[#8E959C] focus:outline-none disabled:opacity-50 max-h-[180px]"
        />

        <div className="mt-3 flex items-end justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
            {/* Content Type Selector */}
            <div
              role="group"
              aria-label="Content type"
              className="flex items-center rounded-full bg-[#131314]/80 p-0.5 border border-white/[0.06]"
            >
              {CONTENT_TYPES.map((type) => {
                const active = contentType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    disabled={disabled}
                    aria-pressed={active}
                    onClick={() => onContentTypeChange(type)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                      active
                        ? 'bg-[#282A2C] text-white'
                        : 'text-[#8E959C] hover:text-[#E3E3E3]'
                    }`}
                  >
                    {CONTENT_TYPE_LABELS[type]}
                  </button>
                );
              })}
            </div>

            {/* Funnel Stage Selector */}
            <div
              role="group"
              aria-label="Funnel stage"
              className="flex items-center rounded-full bg-[#131314]/80 p-0.5 border border-white/[0.06]"
            >
              {FUNNEL_STAGES.map((stage) => {
                const active = funnelStage === stage;
                return (
                  <button
                    key={stage}
                    type="button"
                    disabled={disabled}
                    aria-pressed={active}
                    onClick={() => onFunnelStageChange(stage)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                      active
                        ? 'bg-[#282A2C] text-[#E2B74B]'
                        : 'text-[#8E959C] hover:text-[#E3E3E3]'
                    }`}
                  >
                    {FUNNEL_STAGE_LABELS[stage]}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={onSubmit}
            disabled={disabled || !value.trim()}
            aria-label="Send prompt"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#D91E26] text-white hover:bg-[#E62E36] disabled:bg-[#2F3135] disabled:text-[#6E747B] transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <ArrowUp className="h-4 w-4 stroke-[2.25]" />
          </button>
        </div>
      </div>
    </div>
  );
};
