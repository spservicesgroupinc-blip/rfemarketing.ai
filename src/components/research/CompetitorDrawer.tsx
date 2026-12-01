import React from 'react';
import { X } from 'lucide-react';
import { scoreCompetitor } from '../../services/analysisEngine';
import {
  METRIC_KEYS,
  METRIC_LABELS,
  type Competitor,
  type Finding,
  type MetricConfidence,
  type MetricKey,
} from '../../schemas/research';
import { Badge, ScoreBar } from './ui';

const CONFIDENCE: MetricConfidence[] = ['verified', 'estimated', 'unverified'];

export const CompetitorDrawer: React.FC<{
  competitor: Competitor;
  findings: Finding[];
  onClose: () => void;
  onChange: (competitor: Competitor) => void;
}> = ({ competitor, findings, onClose, onChange }) => {
  const score = scoreCompetitor(competitor);
  const related = findings.filter((f) => f.competitor === competitor.name);

  const setMetric = (metric: MetricKey, value: number) =>
    onChange({ ...competitor, metrics: { ...competitor.metrics, [metric]: value } });

  const setConfidence = (metric: MetricKey, confidence: MetricConfidence) =>
    onChange({
      ...competitor,
      metricConfidence: { ...competitor.metricConfidence, [metric]: confidence },
    });

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-label={`${competitor.name} details`}>
      <div className="h-full w-full max-w-xl overflow-y-auto border-l border-white/[0.08] bg-[#17181A] p-5 sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-semibold text-white">{competitor.name}</h2>
              {competitor.isSelf && <Badge tone="gold">You</Badge>}
            </div>
            <p className="mt-1 text-xs text-[#8E959C]">
              {competitor.headquarters}
              {competitor.website && (
                <>
                  {' · '}
                  <a href={competitor.website} target="_blank" rel="noreferrer" className="text-[#E2B74B]/90 hover:text-[#E2B74B]">
                    Website
                  </a>
                </>
              )}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close competitor details" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#9AA0A6] hover:bg-white/[0.08] hover:text-white cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-5 flex items-center justify-between rounded-xl bg-[#1E1F20] p-4">
          <span className="text-xs text-[#8E959C]">Weighted score</span>
          <ScoreBar value={score.score0to100} highlight={competitor.isSelf} />
        </div>

        {competitor.knownFor && <p className="mb-5 text-xs leading-relaxed text-[#C4C7C5]">{competitor.knownFor}</p>}

        {competitor.keyProducts.length > 0 && (
          <div className="mb-5">
            <h3 className="mb-2 text-[11px] uppercase tracking-wider text-[#8E959C]">Key products</h3>
            <ul className="space-y-1 text-xs text-[#C4C7C5]">
              {competitor.keyProducts.slice(0, 10).map((p) => <li key={p}>· {p}</li>)}
            </ul>
          </div>
        )}

        <h3 className="mb-3 text-[11px] uppercase tracking-wider text-[#8E959C]">
          Metrics — edits recalculate instantly and save locally
        </h3>
        <div className="space-y-3">
          {METRIC_KEYS.map((metric) => {
            const confidence = competitor.metricConfidence[metric] ?? 'estimated';
            const value = competitor.metrics[metric] ?? 5;
            return (
              <div key={metric} className="grid grid-cols-[1fr_auto] items-center gap-2">
                <label htmlFor={`${competitor.id}-${metric}`} className="text-xs text-[#C4C7C5]">
                  {METRIC_LABELS[metric]}
                </label>
                <span className="text-xs tabular-nums text-[#8E959C]">{value}</span>
                <input
                  id={`${competitor.id}-${metric}`}
                  type="range"
                  min={0}
                  max={10}
                  step={1}
                  value={value}
                  onChange={(e) => setMetric(metric, Number(e.target.value))}
                  className="col-span-1 h-1 w-full accent-[#E2B74B]"
                />
                <select
                  value={confidence}
                  onChange={(e) => setConfidence(metric, e.target.value as MetricConfidence)}
                  aria-label={`${METRIC_LABELS[metric]} confidence`}
                  className={`rounded-lg border px-2 py-1 text-[10px] focus:outline-none ${
                    confidence === 'unverified'
                      ? 'border-[#D91E26]/40 bg-[#D91E26]/10 text-[#F28B82]'
                      : 'border-white/[0.08] bg-[#131314] text-[#8E959C]'
                  }`}
                >
                  {CONFIDENCE.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            );
          })}
        </div>

        {(['strengths', 'weaknesses', 'opportunities', 'threats'] as const).map((key) =>
          competitor.swot[key].length > 0 ? (
            <div key={key} className="mt-6">
              <h3 className="mb-2 text-[11px] uppercase tracking-wider text-[#8E959C]">{key}</h3>
              <ul className="space-y-1.5 text-xs leading-relaxed text-[#C4C7C5]">
                {competitor.swot[key].map((item) => <li key={item}>· {item}</li>)}
              </ul>
            </div>
          ) : null
        )}

        {related.length > 0 && (
          <div className="mt-6">
            <h3 className="mb-2 text-[11px] uppercase tracking-wider text-[#8E959C]">Findings</h3>
            {related.map((finding) => (
              <div key={finding.id} className="mb-3 rounded-xl bg-[#1E1F20] p-3 text-xs leading-relaxed text-[#C4C7C5]">
                {finding.content}
                {finding.sourceUrl && (
                  <a href={finding.sourceUrl} target="_blank" rel="noreferrer" className="mt-2 block text-[11px] text-[#E2B74B]/90 hover:text-[#E2B74B]">
                    {finding.sourceTitle || finding.sourceUrl}
                  </a>
                )}
              </div>
            ))}
          </div>
        )}

        {competitor.researchNotes.length > 0 && (
          <div className="mt-6">
            <h3 className="mb-2 text-[11px] uppercase tracking-wider text-[#8E959C]">Research notes</h3>
            <ul className="space-y-1.5 text-xs leading-relaxed text-[#8E959C]">
              {competitor.researchNotes.map((note) => <li key={note}>· {note}</li>)}
            </ul>
          </div>
        )}

        <p className="mt-6 text-[11px] text-[#7A8087]">Data as of {competitor.asOf || 'not recorded'}.</p>
      </div>
    </div>
  );
};
