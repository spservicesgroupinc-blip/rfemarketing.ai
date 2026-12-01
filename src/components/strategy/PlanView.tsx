import React, { useState } from 'react';
import { Download, Printer, RotateCcw } from 'lucide-react';
import { markdownToHtmlDocument, planDocToMarkdown } from '../../services/planRenderer';
import type { PlanDoc } from '../../schemas/strategy';
import { downloadTextFile } from '../../utils/download';
import { ActionButton, Badge } from '../research/ui';

export const PlanView: React.FC<{
  doc: PlanDoc;
  isDemo: boolean;
  onRegenerate: () => void;
  onEditSection: (sectionId: string, markdown: string) => void;
}> = ({ doc, isDemo, onRegenerate, onEditSection }) => {
  const [activeId, setActiveId] = useState(doc.sections[0]?.id ?? '');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const active = doc.sections.find((s) => s.id === activeId) ?? doc.sections[0];

  const exportHtml = () => {
    const html = markdownToHtmlDocument(planDocToMarkdown(doc), doc.title, `Prepared ${doc.asOf.slice(0, 10)}`);
    downloadTextFile(`${doc.id}.html`, html, 'text/html');
  };

  const print = () => {
    const html = markdownToHtmlDocument(planDocToMarkdown(doc), doc.title, `Prepared ${doc.asOf.slice(0, 10)}`);
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-[#1E1F20] p-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-[15px] font-semibold text-white">{doc.title}</h2>
            {isDemo && <Badge tone="red">Demo profile</Badge>}
          </div>
          <p className="mt-1 text-[11px] text-[#8E959C]">
            Generated {doc.asOf.slice(0, 10)} · {doc.sections.length} sections · deterministic model
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionButton onClick={onRegenerate} title="Rebuild every section from the current venture inputs; edits are replaced">
            <RotateCcw className="h-3.5 w-3.5" /> Regenerate
          </ActionButton>
          <ActionButton onClick={() => downloadTextFile(`${doc.id}.md`, planDocToMarkdown(doc), 'text/markdown')}>
            <Download className="h-3.5 w-3.5" /> Markdown
          </ActionButton>
          <ActionButton onClick={exportHtml}><Download className="h-3.5 w-3.5" /> HTML</ActionButton>
          <ActionButton variant="primary" onClick={print}><Printer className="h-3.5 w-3.5" /> Print / PDF</ActionButton>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <nav aria-label="Plan sections" className="space-y-0.5 rounded-2xl border border-white/[0.07] bg-[#1E1F20] p-3">
          {doc.sections.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => {
                setActiveId(section.id);
                setEditing(false);
              }}
              aria-current={active?.id === section.id}
              className={`w-full rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                active?.id === section.id ? 'bg-[#282A2C] text-white' : 'text-[#9AA0A6] hover:text-white'
              }`}
            >
              {section.title}
              {section.generatedBy === 'edited' && <span className="ml-1 text-[#E2B74B]">•</span>}
            </button>
          ))}
        </nav>

        <section className="rounded-2xl border border-white/[0.07] bg-[#1E1F20] p-5">
          {active && (
            <>
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="font-display text-sm font-semibold text-white">{active.title}</h3>
                <ActionButton
                  onClick={() => {
                    if (editing && draft !== active.markdown) onEditSection(active.id, draft);
                    if (!editing) setDraft(active.markdown);
                    setEditing(!editing);
                  }}
                >
                  {editing ? 'Save section' : 'Edit Markdown'}
                </ActionButton>
              </div>
              {editing ? (
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  aria-label={`Edit ${active.title}`}
                  rows={26}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#131314] p-4 font-mono text-[11px] leading-relaxed text-[#E3E3E3] focus:border-[#E2B74B]/50 focus:outline-none"
                />
              ) : (
                <pre className="max-h-[65vh] overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-[#C4C7C5]">
                  {active.markdown}
                </pre>
              )}
              {active.skillIds.length > 0 && !editing && (
                <p className="mt-4 border-t border-white/[0.06] pt-3 text-[11px] text-[#7A8087]">
                  Skills applied: {active.skillIds.join(', ')} · method guidance only, no market figures
                </p>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};
