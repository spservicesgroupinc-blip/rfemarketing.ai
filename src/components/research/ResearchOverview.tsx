import React, { useMemo } from 'react';
import { gapAnalysis, rankCompetitors } from '../../services/analysisEngine';
import { METRIC_LABELS, type MetricKey, type ResearchWorkspace } from '../../schemas/research';
import { Badge, KpiCard, Panel, ScoreBar } from './ui';

export const ResearchOverview: React.FC<{
  workspace: ResearchWorkspace;
  onSelectCompetitor: (id: string) => void;
}> = ({ workspace, onSelectCompetitor }) => {
  const market = useMemo(() => workspace.competitors.filter((c) => !c.isSelf), [workspace]);
  const ranked = useMemo(() => rankCompetitors(market), [market]);
  const gaps = useMemo(() => gapAnalysis(market), [market]);
  const self = workspace.competitors.find((c) => c.isSelf);
  const selfRanked = useMemo(
    () => (self ? rankCompetitors([...market, self]).find((row) => row.isSelf) : undefined),
    [market, self]
  );

  const biggestGaps = Object.entries(gaps.gaps)
    .sort((a, b) => b[1].gap - a[1].gap)
    .slice(0, 5);
  const quotes = workspace.findings.filter((f) => f.content.includes("'") || f.content.includes('"')).slice(0, 3);
  const equipmentCount = market.filter((c) => c.category !== 'material_supplier').length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Competitors" value={String(market.length)} note={`${equipmentCount} equipment records, 4 material suppliers`} />
        <KpiCard label="Opportunity score" value={gaps.totalOpportunity.toFixed(1)} note="Sum of unmet-need gaps across 14 metrics" />
        <KpiCard label="Findings" value={String(workspace.findings.length)} note="Captured reviews, pricing and demand signals" />
        <KpiCard label="As of" value={workspace.asOf} note="Scores are research judgements, not audited financials" />
      </div>

      {self && selfRanked && (
        <button
          type="button"
          onClick={() => onSelectCompetitor(self.id)}
          className="flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2B74B]/25 bg-[#E2B74B]/[0.06] p-4 text-left transition-colors hover:bg-[#E2B74B]/[0.1] cursor-pointer"
        >
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-semibold text-white">{self.name}</span>
              <Badge tone="gold">You</Badge>
            </div>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#9AA0A6]">
              Rank {selfRanked.rank} of {market.length + 1} including RFE. Weakest area:{' '}
              {METRIC_LABELS[selfRanked.weakestMetric]}. Unverified metrics are placeholders, never claims.
            </p>
          </div>
          <ScoreBar value={selfRanked.score0to100} highlight />
        </button>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Top 5 by score" subtitle="Weighted across 14 metrics">
          <ul className="space-y-3">
            {ranked.slice(0, 5).map((row) => (
              <li key={row.competitorId} className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onSelectCompetitor(row.competitorId)}
                  className="min-w-0 text-left text-[13px] text-[#D2D5D8] hover:text-white cursor-pointer"
                >
                  <span className="mr-2 text-[#7A8087] tabular-nums">{row.rank}.</span>
                  <span className="truncate">{row.competitorName}</span>
                </button>
                <ScoreBar value={row.score0to100} />
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Biggest unmet needs" subtitle="Gap between the best competitor and a perfect 10">
          <ul className="space-y-3">
            {biggestGaps.map(([metric, gap]) => (
              <li key={metric}>
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#D2D5D8]">{METRIC_LABELS[metric as MetricKey]}</span>
                  <span className="text-[#8E959C]">
                    gap {gap.gap.toFixed(1)} · best: {gap.bestCompetitor ?? '—'}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                  <div className="h-full rounded-full bg-[#D91E26]/70" style={{ width: `${(gap.gap / 10) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title="What buyers say" subtitle="From captured Reddit and industry findings, with sources">
        <div className="grid gap-3 md:grid-cols-3">
          {(quotes.length > 0 ? quotes : workspace.findings.slice(0, 3)).map((finding) => (
            <figure key={finding.id} className="rounded-xl bg-[#131314]/70 p-4">
              <blockquote className="text-xs leading-relaxed text-[#C4C7C5] line-clamp-6">
                {finding.content}
              </blockquote>
              <figcaption className="mt-3 text-[11px] text-[#7A8087]">
                {finding.sourceUrl ? (
                  <a href={finding.sourceUrl} target="_blank" rel="noreferrer" className="hover:text-[#E2B74B]">
                    {finding.sourceTitle || finding.competitor}
                  </a>
                ) : (
                  finding.competitor
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      </Panel>

      {workspace.priceAnchors.length > 0 && (
        <Panel title="Price anchors" subtitle="Published prices from RFE comparison pages and market listings">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-[#7A8087]">
                  <th className="pb-2 pr-4 font-medium">Comparison</th>
                  <th className="pb-2 pr-4 font-medium">Low</th>
                  <th className="pb-2 pr-4 font-medium">High</th>
                  <th className="pb-2 font-medium">Note</th>
                </tr>
              </thead>
              <tbody className="text-[#C4C7C5]">
                {workspace.priceAnchors.map((anchor) => (
                  <tr key={anchor.label} className="border-t border-white/[0.06]">
                    <td className="py-2.5 pr-4">{anchor.label}</td>
                    <td className="py-2.5 pr-4 tabular-nums">${anchor.low.toLocaleString()}</td>
                    <td className="py-2.5 pr-4 tabular-nums">${anchor.high.toLocaleString()}</td>
                    <td className="py-2.5 text-[#8E959C]">{anchor.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
};
