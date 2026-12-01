import React, { useMemo, useState } from 'react';
import { rankCompetitors } from '../../services/analysisEngine';
import {
  CATEGORY_LABELS,
  METRIC_LABELS,
  type Competitor,
} from '../../schemas/research';
import { Badge, ScoreBar } from './ui';

type SortKey = 'score' | 'name' | 'weakest';

export const CompetitorTable: React.FC<{
  competitors: Competitor[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}> = ({ competitors, selectedId, onSelect }) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | Competitor['category']>('all');
  const [sortKey, setSortKey] = useState<SortKey>('score');

  const rows = useMemo(() => {
    const ranked = rankCompetitors(competitors.filter((c) => !c.isSelf));
    const self = competitors.find((c) => c.isSelf);
    const all = self ? [...ranked, ...rankCompetitors([self]).map((r) => ({ ...r, rank: 0 }))] : ranked;
    const q = query.trim().toLowerCase();
    const filtered = all.filter((row) => {
      if (category !== 'all' && row.category !== category) return false;
      return !q || row.competitorName.toLowerCase().includes(q);
    });
    const sorted = [...filtered].sort((a, b) => {
      if (a.isSelf) return -1;
      if (b.isSelf) return 1;
      if (sortKey === 'name') return a.competitorName.localeCompare(b.competitorName);
      if (sortKey === 'weakest') return a.metricDetail[a.weakestMetric].rawScore - b.metricDetail[b.weakestMetric].rawScore;
      return b.score0to100 - a.score0to100;
    });
    return sorted;
  }, [competitors, query, category, sortKey]);

  return (
    <section className="rounded-2xl border border-white/[0.07] bg-[#1E1F20] p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search competitors…"
          aria-label="Search competitors"
          className="w-full max-w-xs rounded-xl border border-white/[0.07] bg-[#131314]/80 px-3 py-2 text-xs text-[#E3E3E3] placeholder:text-[#7A8087] focus:border-[#E2B74B]/50 focus:outline-none"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as typeof category)}
          aria-label="Filter by category"
          className="rounded-xl border border-white/[0.07] bg-[#131314]/80 px-3 py-2 text-xs text-[#C4C7C5] focus:border-[#E2B74B]/50 focus:outline-none"
        >
          <option value="all">All categories</option>
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <select
          value={sortKey}
          onChange={(e) => setSortKey(e.target.value as SortKey)}
          aria-label="Sort competitors"
          className="rounded-xl border border-white/[0.07] bg-[#131314]/80 px-3 py-2 text-xs text-[#C4C7C5] focus:border-[#E2B74B]/50 focus:outline-none"
        >
          <option value="score">Sort: score</option>
          <option value="name">Sort: name</option>
          <option value="weakest">Sort: weakest metric</option>
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-[#7A8087]">
              <th scope="col" className="pb-2 pr-3 font-medium">Rank</th>
              <th scope="col" className="pb-2 pr-3 font-medium">Competitor</th>
              <th scope="col" className="pb-2 pr-3 font-medium">Category</th>
              <th scope="col" className="pb-2 pr-3 font-medium">Score</th>
              <th scope="col" className="pb-2 font-medium">Weakest metric</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.competitorId} className={`border-t border-white/[0.06] ${row.isSelf ? 'bg-[#E2B74B]/[0.05]' : ''}`}>
                <td className="py-2.5 pr-3 text-[#7A8087] tabular-nums">{row.isSelf ? '—' : row.rank}</td>
                <td className="py-2.5 pr-3">
                  <button
                    type="button"
                    onClick={() => onSelect(row.competitorId)}
                    aria-current={selectedId === row.competitorId}
                    className="flex items-center gap-2 text-left text-[#D2D5D8] hover:text-white cursor-pointer"
                  >
                    <span>{row.competitorName}</span>
                    {row.isSelf && <Badge tone="gold">You</Badge>}
                  </button>
                </td>
                <td className="py-2.5 pr-3 text-[#8E959C]">{CATEGORY_LABELS[row.category]}</td>
                <td className="py-2.5 pr-3"><ScoreBar value={row.score0to100} highlight={row.isSelf} /></td>
                <td className="py-2.5 text-[#8E959C]">{METRIC_LABELS[row.weakestMetric]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="py-8 text-center text-xs text-[#7A8087]">No competitors match this filter.</p>}
      </div>
    </section>
  );
};
