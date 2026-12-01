import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { SKILL_INDEX, skillUrl, type SkillMeta } from '../../data/skills';
import { loadAttachedSkills, toggleAttachedSkill } from '../../services/skillSelector';
import { ActionButton, Badge } from '../research/ui';

export const SkillsView: React.FC = () => {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<SkillMeta | null>(null);
  const [markdown, setMarkdown] = useState('');
  const [attached, setAttached] = useState<string[]>(loadAttachedSkills);

  const skills = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SKILL_INDEX;
    return SKILL_INDEX.filter((s) => `${s.id} ${s.description}`.toLowerCase().includes(q));
  }, [query]);

  const open = async (skill: SkillMeta) => {
    setSelected(skill);
    setMarkdown('');
    try {
      const response = await fetch(skillUrl(skill.id));
      setMarkdown(response.ok ? await response.text() : 'Could not load this skill document.');
    } catch {
      setMarkdown('Could not load this skill document.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-[#1E1F20] p-4">
        <div>
          <h2 className="font-display text-[15px] font-semibold text-white">Marketing skill library</h2>
          <p className="mt-1 text-[11px] text-[#8E959C]">
            53 MIT-licensed methods from coreyhaines31/marketingskills. Skills guide the work; they never supply market numbers.
          </p>
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search skills…"
          aria-label="Search skills"
          className="w-full max-w-xs rounded-xl border border-white/[0.07] bg-[#131314]/80 px-3 py-2 text-xs text-[#E3E3E3] placeholder:text-[#7A8087] focus:border-[#E2B74B]/50 focus:outline-none"
        />
      </div>

      {attached.length > 0 && (
        <p className="text-xs text-[#E2B74B]">Attached to the next run: {attached.join(', ')}</p>
      )}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {skills.map((skill) => (
          <div key={skill.id} className="flex flex-col rounded-2xl border border-white/[0.07] bg-[#1E1F20] p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="font-display text-sm font-semibold text-white">{skill.name}</span>
              {skill.version && <Badge>v{skill.version}</Badge>}
            </div>
            <p className="mb-3 flex-1 text-[11px] leading-relaxed text-[#8E959C] line-clamp-4">{skill.description}</p>
            <div className="flex gap-2">
              <ActionButton onClick={() => void open(skill)}>Read</ActionButton>
              <ActionButton
                variant={attached.includes(skill.id) ? 'primary' : 'ghost'}
                onClick={() => setAttached(toggleAttachedSkill(skill.id))}
                title="Attach this skill to the next strategy run"
              >
                {attached.includes(skill.id) ? 'Attached' : 'Attach'}
              </ActionButton>
            </div>
          </div>
        ))}
      </div>

      <p className="text-[11px] text-[#7A8087]">
        MIT License, Copyright (c) 2025 Corey Haines. Full notice bundled at /skills/LICENSE and /skills/ATTRIBUTION.md.
      </p>

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-label={selected.name}>
          <div className="h-full w-full max-w-2xl overflow-y-auto border-l border-white/[0.08] bg-[#17181A] p-5 sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">{selected.name}</h2>
                <p className="mt-1 text-xs text-[#8E959C]">{selected.bytes.toLocaleString()} bytes · {selected.headings.length} core sections</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close skill" className="flex h-9 w-9 items-center justify-center rounded-full text-[#9AA0A6] hover:bg-white/[0.08] hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <pre className="whitespace-pre-wrap rounded-xl bg-[#131314]/70 p-4 font-mono text-[11px] leading-relaxed text-[#C4C7C5]">
              {markdown || 'Loading…'}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
