import React, { useRef, useState } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import {
  addFinding,
  importResearchWorkspace,
  loadResearchWorkspace,
  resetResearchWorkspace,
  saveResearchWorkspace,
  updateCompetitor,
} from '../../services/researchStore';
import { buildMarketReportMarkdown } from '../../services/researchReport';
import { downloadTextFile } from '../../utils/download';
import type { Competitor, Finding } from '../../schemas/research';
import { ActionButton } from './ui';
import { ResearchOverview } from './ResearchOverview';
import { CompetitorTable } from './CompetitorTable';
import { CompetitorDrawer } from './CompetitorDrawer';
import { FindingsFeed } from './FindingsFeed';

export type ResearchView = 'overview' | 'competitors' | 'findings' | 'report';

export const RESEARCH_NAV: { id: ResearchView; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'competitors', label: 'Competitors' },
  { id: 'findings', label: 'Findings' },
  { id: 'report', label: 'Market report' },
];

export const ResearchWorkspace: React.FC<{
  view: ResearchView;
  onViewChange: (view: ResearchView) => void;
}> = ({ view, onViewChange }) => {
  const [workspace, setWorkspace] = useState(loadResearchWorkspace);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selected = workspace.competitors.find((c) => c.id === selectedId) ?? null;

  const update = (next: typeof workspace) => {
    setWorkspace(next);
    saveResearchWorkspace(next);
  };

  const handleCompetitorChange = (competitor: Competitor) =>
    update(updateCompetitor(workspace, competitor.id, () => competitor));

  const handleAddFinding = (finding: Omit<Finding, 'id' | 'retrievedAt'>) =>
    update(addFinding(workspace, finding));

  const handleImport = async (file: File) => {
    try {
      const next = importResearchWorkspace(await file.text());
      setWorkspace(next);
      setNotice(`Imported ${next.competitors.length} competitors and ${next.findings.length} findings.`);
    } catch (err) {
      setNotice(`Import failed: ${err instanceof Error ? err.message : 'invalid workspace JSON'}`);
    }
  };

  const openCompetitor = (id: string) => {
    setSelectedId(id);
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-4 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white">Market research</h1>
          <p className="mt-1 text-xs text-[#8E959C]">
            {workspace.name} · as of {workspace.asOf} · saved locally in this browser
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ActionButton onClick={() => fileInputRef.current?.click()} title="Import a research workspace JSON file">
            <Upload className="h-3.5 w-3.5" /> Import
          </ActionButton>
          <ActionButton
            onClick={() => downloadTextFile(`${workspace.id}.json`, JSON.stringify(workspace, null, 2), 'application/json')}
            title="Download the workspace as JSON"
          >
            <Download className="h-3.5 w-3.5" /> Export
          </ActionButton>
          <ActionButton
            onClick={() => {
              if (window.confirm('Reset to the seeded Dec 2026 dataset? Your edits will be discarded.')) {
                update(resetResearchWorkspace());
                setNotice('Reset to the seeded dataset.');
              }
            }}
            title="Restore the seeded dataset"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </ActionButton>
        </div>
      </div>

      <div role="tablist" aria-label="Research views" className="mb-5 flex flex-wrap gap-1 rounded-xl bg-[#1E1F20] p-1">
        {RESEARCH_NAV.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={view === item.id}
            onClick={() => onViewChange(item.id)}
            className={`rounded-lg px-3.5 py-1.5 text-xs transition-colors cursor-pointer ${
              view === item.id ? 'bg-[#282A2C] text-white' : 'text-[#8E959C] hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {notice && <p role="status" className="mb-4 text-xs text-[#E2B74B]">{notice}</p>}

      {view === 'overview' && <ResearchOverview workspace={workspace} onSelectCompetitor={openCompetitor} />}
      {view === 'competitors' && (
        <CompetitorTable competitors={workspace.competitors} selectedId={selectedId} onSelect={openCompetitor} />
      )}
      {view === 'findings' && <FindingsFeed workspace={workspace} onAdd={handleAddFinding} />}
      {view === 'report' && (
        <section className="rounded-2xl border border-white/[0.07] bg-[#1E1F20] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-[15px] font-semibold text-white">Generated market report</h2>
            <ActionButton
              variant="primary"
              onClick={() =>
                downloadTextFile(`market-report-${workspace.asOf}.md`, buildMarketReportMarkdown(workspace), 'text/markdown')
              }
            >
              <Download className="h-3.5 w-3.5" /> Download Markdown
            </ActionButton>
          </div>
          <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-xl bg-[#131314]/70 p-4 font-mono text-[11px] leading-relaxed text-[#C4C7C5]">
            {buildMarketReportMarkdown(workspace)}
          </pre>
        </section>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-label="Import research workspace JSON"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleImport(file);
          e.target.value = '';
        }}
      />

      {selected && (
        <CompetitorDrawer
          competitor={selected}
          findings={workspace.findings}
          onClose={() => setSelectedId(null)}
          onChange={handleCompetitorChange}
        />
      )}
    </div>
  );
};
