import React, { useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { buildVentureModel } from '../../services/businessModel';
import { buildPlanDoc } from '../../services/planRenderer';
import { loadResearchWorkspace } from '../../services/researchStore';
import { loadAttachedSkills } from '../../services/skillSelector';
import {
  loadActiveVentureId,
  loadPlans,
  loadVentures,
  resetVenture,
  saveActiveVentureId,
  savePlan,
  saveVenture,
} from '../../services/strategyStore';
import type { PlanDoc, VentureProfile } from '../../schemas/strategy';
import { ActionButton, Panel } from '../research/ui';
import { ModelView } from './ModelView';
import { PlanView } from './PlanView';
import { VentureForm } from './VentureForm';
import { SkillsView } from './SkillsView';

export type StrategyView = 'venture' | 'model' | 'marketing' | 'business' | 'skills';

export const STRATEGY_NAV: { id: StrategyView; label: string }[] = [
  { id: 'venture', label: 'Venture profile' },
  { id: 'model', label: 'Financial model' },
  { id: 'marketing', label: 'Marketing plan' },
  { id: 'business', label: 'Business plan' },
  { id: 'skills', label: 'Skill library' },
];

export const StrategyWorkspace: React.FC<{
  view: StrategyView;
  onViewChange: (view: StrategyView) => void;
}> = ({ view, onViewChange }) => {
  const [ventures, setVentures] = useState<VentureProfile[]>(loadVentures);
  const [activeId, setActiveId] = useState(loadActiveVentureId);
  const [plans, setPlans] = useState<PlanDoc[]>(loadPlans);
  const [workspace] = useState(loadResearchWorkspace);

  const profile = ventures.find((v) => v.id === activeId) ?? ventures[0];
  const model = useMemo(() => buildVentureModel(profile), [profile]);
  const competitors = workspace.competitors;

  const selectVenture = (id: string) => {
    setActiveId(id);
    saveActiveVentureId(id);
  };

  const updateProfile = (next: VentureProfile) => {
    saveVenture(next);
    setVentures(loadVentures());
  };

  const generate = (kind: 'marketing' | 'business') => {
    const attached = loadAttachedSkills();
    const base = buildPlanDoc(profile, kind, competitors);
    const doc: PlanDoc = {
      ...base,
      sections: base.sections.map((section) => ({
        ...section,
        skillIds: [...new Set([...section.skillIds, ...attached])],
      })),
    };
    setPlans(savePlan(doc));
  };

  const editSection = (kind: 'marketing' | 'business', sectionId: string, markdown: string) => {
    const doc = plans.find((p) => p.id === `plan-${profile.id}-${kind}`);
    if (!doc) return;
    const next: PlanDoc = {
      ...doc,
      updatedAt: new Date().toISOString(),
      sections: doc.sections.map((s) =>
        s.id === sectionId ? { ...s, markdown, generatedBy: 'edited', updatedAt: new Date().toISOString() } : s
      ),
    };
    setPlans(savePlan(next));
  };

  const currentPlan = (kind: 'marketing' | 'business') =>
    plans.find((p) => p.id === `plan-${profile.id}-${kind}`);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-4 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white">Venture strategy</h1>
          <p className="mt-1 text-xs text-[#8E959C]">
            Research → model → plan. Every number is computed from the profile, never written by the AI.
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs text-[#8E959C]">
          Venture
          <select
            value={profile.id}
            onChange={(e) => selectVenture(e.target.value)}
            aria-label="Select venture"
            className="rounded-xl border border-white/[0.1] bg-[#1E1F20] px-3 py-2 text-xs text-white focus:border-[#E2B74B]/50 focus:outline-none"
          >
            {ventures.map((v) => (
              <option key={v.id} value={v.id}>
                {v.companyName}{v.isDemo ? ' (Demo)' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div role="tablist" aria-label="Strategy views" className="mb-5 flex flex-wrap gap-1 rounded-xl bg-[#1E1F20] p-1">
        {STRATEGY_NAV.map((item) => (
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

      {view === 'venture' && (
        <VentureForm
          profile={profile}
          onChange={updateProfile}
          onReset={() => {
            if (window.confirm(`Reset ${profile.companyName} to its seeded profile?`)) {
              resetVenture(profile.id);
              setVentures(loadVentures());
            }
          }}
        />
      )}

      {view === 'model' && <ModelView profile={profile} model={model} />}
      {view === 'skills' && <SkillsView />}

      {(view === 'marketing' || view === 'business') &&
        (currentPlan(view) ? (
          <PlanView
            doc={currentPlan(view)!}
            isDemo={profile.isDemo}
            onRegenerate={() => {
              if (window.confirm('Regenerate from the current inputs? Section edits will be replaced.')) generate(view);
            }}
            onEditSection={(sectionId, markdown) => editSection(view, sectionId, markdown)}
          />
        ) : (
          <Panel
            title={`${profile.companyName} — ${view === 'marketing' ? '12-month marketing plan' : 'Business plan'}`}
            subtitle="Builds the document from the research workspace, the venture narrative and the deterministic financial model."
          >
            <p className="mb-4 text-xs leading-relaxed text-[#9AA0A6]">
              {view === 'marketing'
                ? '13 sections: bets, channels, activation, retention, referral, pricing, 90-day roadmap, idea bank and measurement.'
                : '12 sections: company, problem, market, competition, offer, operations, three-year P&L, risks and milestones.'}
            </p>
            <ActionButton variant="primary" onClick={() => generate(view)}>
              <Sparkles className="h-3.5 w-3.5" /> Generate {view === 'marketing' ? 'marketing' : 'business'} plan
            </ActionButton>
          </Panel>
        ))}
    </div>
  );
};
