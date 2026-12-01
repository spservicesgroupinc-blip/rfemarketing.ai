import React, { useMemo, useState } from 'react';
import {
  FINDING_TYPE_LABELS,
  type Finding,
  type ResearchWorkspace,
} from '../../schemas/research';
import { ActionButton, Badge } from './ui';

const EMPTY_FORM = { competitor: '', type: 'other' as Finding['type'], content: '', sourceUrl: '', sourceTitle: '' };

export const FindingsFeed: React.FC<{
  workspace: ResearchWorkspace;
  onAdd: (finding: Omit<Finding, 'id' | 'retrievedAt'>) => void;
}> = ({ workspace, onAdd }) => {
  const [query, setQuery] = useState('');
  const [type, setType] = useState<'all' | Finding['type']>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const findings = useMemo(() => {
    const q = query.trim().toLowerCase();
    return workspace.findings.filter((f) => {
      if (type !== 'all' && f.type !== type) return false;
      return !q || `${f.competitor} ${f.content}`.toLowerCase().includes(q);
    });
  }, [workspace.findings, query, type]);

  const submit = () => {
    if (!form.competitor.trim() || !form.content.trim()) return;
    onAdd({ ...form, competitor: form.competitor.trim(), content: form.content.trim() });
    setForm(EMPTY_FORM);
    setFormOpen(false);
  };

  return (
    <section className="rounded-2xl border border-white/[0.07] bg-[#1E1F20] p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search findings…"
          aria-label="Search findings"
          className="w-full max-w-xs rounded-xl border border-white/[0.07] bg-[#131314]/80 px-3 py-2 text-xs text-[#E3E3E3] placeholder:text-[#7A8087] focus:border-[#E2B74B]/50 focus:outline-none"
        />
        <select
          value={type}
          onChange={(e) => setType(e.target.value as typeof type)}
          aria-label="Filter findings by type"
          className="rounded-xl border border-white/[0.07] bg-[#131314]/80 px-3 py-2 text-xs text-[#C4C7C5] focus:border-[#E2B74B]/50 focus:outline-none"
        >
          <option value="all">All types</option>
          {Object.entries(FINDING_TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <div className="ml-auto">
          <ActionButton variant="primary" onClick={() => setFormOpen((open) => !open)}>
            {formOpen ? 'Cancel' : 'Add finding'}
          </ActionButton>
        </div>
      </div>

      {formOpen && (
        <div className="mb-5 space-y-3 rounded-xl border border-[#E2B74B]/20 bg-[#131314]/70 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              value={form.competitor}
              onChange={(e) => setForm({ ...form, competitor: e.target.value })}
              placeholder="Competitor or 'Market Themes' *"
              aria-label="Finding competitor"
              className="rounded-xl border border-white/[0.08] bg-[#1E1F20] px-3 py-2 text-xs text-[#E3E3E3] focus:border-[#E2B74B]/50 focus:outline-none"
            />
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value as Finding['type'] })}
              aria-label="Finding type"
              className="rounded-xl border border-white/[0.08] bg-[#1E1F20] px-3 py-2 text-xs text-[#C4C7C5] focus:outline-none"
            >
              {Object.entries(FINDING_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <textarea
            value={form.content}
            onChange={(e) => setForm({ ...form, content: e.target.value })}
            placeholder="What did you learn? Include the source's wording where it matters. *"
            aria-label="Finding content"
            rows={4}
            className="w-full rounded-xl border border-white/[0.08] bg-[#1E1F20] px-3 py-2 text-xs leading-relaxed text-[#E3E3E3] focus:border-[#E2B74B]/50 focus:outline-none"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              value={form.sourceUrl}
              onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
              placeholder="Source URL"
              aria-label="Finding source URL"
              className="rounded-xl border border-white/[0.08] bg-[#1E1F20] px-3 py-2 text-xs text-[#E3E3E3] focus:outline-none"
            />
            <input
              value={form.sourceTitle}
              onChange={(e) => setForm({ ...form, sourceTitle: e.target.value })}
              placeholder="Source title"
              aria-label="Finding source title"
              className="rounded-xl border border-white/[0.08] bg-[#1E1F20] px-3 py-2 text-xs text-[#E3E3E3] focus:outline-none"
            />
          </div>
          <ActionButton variant="primary" onClick={submit}>Save finding</ActionButton>
        </div>
      )}

      <ul className="space-y-3">
        {findings.map((finding) => (
          <li key={finding.id} className="rounded-xl bg-[#131314]/70 p-4">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-white">{finding.competitor}</span>
              <Badge>{FINDING_TYPE_LABELS[finding.type]}</Badge>
              {finding.retrievedAt && (
                <span className="text-[10px] text-[#7A8087]">{finding.retrievedAt.slice(0, 10)}</span>
              )}
            </div>
            <p className="text-xs leading-relaxed text-[#C4C7C5]">{finding.content}</p>
            {finding.sourceUrl && (
              <a href={finding.sourceUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[11px] text-[#E2B74B]/90 hover:text-[#E2B74B]">
                {finding.sourceTitle || finding.sourceUrl}
              </a>
            )}
          </li>
        ))}
      </ul>
      {findings.length === 0 && <p className="py-8 text-center text-xs text-[#7A8087]">No findings match this filter.</p>}
    </section>
  );
};
