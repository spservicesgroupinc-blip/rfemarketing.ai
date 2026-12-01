import React from 'react';
import { Check, Loader2 } from 'lucide-react';
import type {
  PipelineProgressEvent,
  PipelineStepId,
} from '../services/pipelineService';

interface PipelineProgressProps {
  progress: PipelineProgressEvent;
}

const STEPS: { id: PipelineStepId; number: string; label: string }[] = [
  { id: 'hooks', number: '1', label: 'Brainstorming 5 hooks' },
  { id: 'script', number: '2', label: 'Writing full script' },
  { id: 'critic', number: '3', label: 'Brand critic review' },
];

export const PipelineProgress: React.FC<PipelineProgressProps> = ({ progress }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full rounded-2xl bg-[#1E1F20] border border-white/[0.08] px-6 py-5"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {STEPS.map((step, index) => {
          const isCompleted = progress.completedSteps.includes(step.id);
          const isCurrent = progress.currentStep === step.id;

          return (
            <React.Fragment key={step.id}>
              <div
                className={`flex items-center gap-2 transition-colors ${
                  isCompleted
                    ? 'text-[#81C995]'
                    : isCurrent
                    ? 'text-white font-medium'
                    : 'text-[#7A8087]'
                }`}
              >
                {isCompleted ? (
                  <Check className="h-4 w-4 shrink-0" />
                ) : isCurrent ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#E2B74B]" />
                ) : (
                  <span className="font-mono text-xs tabular-nums text-[#696F76]">
                    {step.number}.
                  </span>
                )}
                <span>
                  {isCompleted || isCurrent ? `${step.number}. ` : ''}
                  {step.label}
                </span>
              </div>
              {index < STEPS.length - 1 && (
                <span aria-hidden="true" className="text-[#565B61]">
                  →
                </span>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {progress.detail && (
        <p className="mt-2.5 text-xs text-[#9AA0A6]">{progress.detail}…</p>
      )}
    </div>
  );
};
