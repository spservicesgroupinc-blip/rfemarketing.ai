import React, { useState } from 'react';
import type { VentureProfile } from '../../schemas/strategy';
import { ActionButton, Badge, Panel } from '../research/ui';

const inputClass =
  'w-full rounded-xl border border-white/[0.08] bg-[#131314]/80 px-3 py-2 text-xs text-[#E3E3E3] focus:border-[#E2B74B]/50 focus:outline-none';

function TextField({
  label,
  value,
  onChange,
  area = false,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  area?: boolean;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] text-[#8E959C]">{label}</span>
      {area ? (
        <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} className={inputClass} />
      ) : (
        <input value={value} onChange={(e) => onChange(e.target.value)} className={inputClass} />
      )}
      {hint && <span className="mt-1 block text-[10px] text-[#7A8087]">{hint}</span>}
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
  percent = false,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  percent?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] text-[#8E959C]">{label}</span>
      <input
        type="number"
        value={percent ? Number((value * 100).toFixed(2)) : value}
        step={percent ? 1 : undefined}
        onChange={(e) => {
          const raw = Number(e.target.value);
          onChange(percent ? raw / 100 : raw);
        }}
        className={inputClass}
      />
    </label>
  );
}

export const VentureForm: React.FC<{
  profile: VentureProfile;
  onChange: (profile: VentureProfile) => void;
  onReset: () => void;
}> = ({ profile, onChange, onReset }) => {
  const [jsonOpen, setJsonOpen] = useState(false);
  const [jsonDraft, setJsonDraft] = useState('');
  const [jsonError, setJsonError] = useState('');

  const set = <K extends keyof VentureProfile>(key: K, value: VentureProfile[K]) =>
    onChange({ ...profile, [key]: value });
  const setFin = <K extends keyof VentureProfile['financials']>(key: K, value: VentureProfile['financials'][K]) =>
    onChange({ ...profile, financials: { ...profile.financials, [key]: value } });
  const setGoals = <K extends keyof VentureProfile['goals']>(key: K, value: VentureProfile['goals'][K]) =>
    onChange({ ...profile, goals: { ...profile.goals, [key]: value } });
  const setMarket = <K extends keyof VentureProfile['market']>(key: K, value: VentureProfile['market'][K]) =>
    onChange({ ...profile, market: { ...profile.market, [key]: value } });

  const setVolume = (index: 0 | 1 | 2, value: number) => {
    const unitVolume = [...profile.financials.unitVolume] as [number, number, number];
    unitVolume[index] = value;
    setFin('unitVolume', unitVolume);
    if (index === 0) setGoals('year1Units', value);
    if (index === 2) setGoals('year3Units', value);
  };

  const setMarketing = (index: 0 | 1 | 2, value: number) => {
    const marketingSpend = [...profile.financials.marketingSpend] as [number, number, number];
    marketingSpend[index] = value;
    onChange({
      ...profile,
      financials: { ...profile.financials, marketingSpend },
      budget: index === 0 ? { ...profile.budget, year1Marketing: value } : profile.budget,
    });
  };

  return (
    <div className="space-y-4">
      {profile.isDemo && (
        <p className="rounded-2xl border border-[#D91E26]/30 bg-[#D91E26]/[0.07] p-4 text-xs text-[#F2B8B5]">
          Demo profile — Ridgeline is a worked example used for engine parity. These are not RFE's financials.
        </p>
      )}

      <Panel
        title="Company"
        subtitle={`${profile.businessModel.replace(/_/g, ' ')} · ${profile.stage}`}
        actions={
          <>
            <ActionButton
              onClick={() => {
                setJsonDraft(JSON.stringify(profile, null, 2));
                setJsonOpen((open) => !open);
                setJsonError('');
              }}
            >
              {jsonOpen ? 'Close JSON' : 'Edit raw JSON'}
            </ActionButton>
            <ActionButton onClick={onReset}>Reset to seed</ActionButton>
          </>
        }
      >
        <div className="grid gap-3 md:grid-cols-2">
          <TextField label="Company name" value={profile.companyName} onChange={(v) => set('companyName', v)} />
          <TextField label="Category" value={profile.category} onChange={(v) => set('category', v)} />
          <div className="md:col-span-2">
            <TextField label="One-liner" value={profile.oneLiner} onChange={(v) => set('oneLiner', v)} area />
          </div>
          <div className="md:col-span-2">
            <TextField label="Positioning" value={profile.positioning} onChange={(v) => set('positioning', v)} area />
          </div>
          <TextField label="Service region" value={profile.serviceRegion} onChange={(v) => set('serviceRegion', v)} />
          <TextField label="Location" value={profile.location} onChange={(v) => set('location', v)} />
          <div className="md:col-span-2">
            <TextField label="Warranty terms" value={profile.warranty} onChange={(v) => set('warranty', v)} area />
          </div>
        </div>
      </Panel>

      {jsonOpen && (
        <Panel title="Raw profile JSON" subtitle="Full profile including packages, channels, team and the narrative content pack">
          <textarea
            value={jsonDraft}
            onChange={(e) => setJsonDraft(e.target.value)}
            rows={22}
            aria-label="Raw venture profile JSON"
            className="w-full rounded-xl border border-white/[0.1] bg-[#131314] p-4 font-mono text-[11px] leading-relaxed text-[#E3E3E3] focus:border-[#E2B74B]/50 focus:outline-none"
          />
          {jsonError && <p role="alert" className="mt-2 text-xs text-[#F28B82]">{jsonError}</p>}
          <div className="mt-3">
            <ActionButton
              variant="primary"
              onClick={() => {
                try {
                  onChange(JSON.parse(jsonDraft));
                  setJsonError('');
                } catch (err) {
                  setJsonError(err instanceof Error ? err.message : 'Invalid JSON');
                }
              }}
            >
              Apply JSON
            </ActionButton>
          </div>
        </Panel>
      )}

      <Panel title="Volume, pricing and margins" subtitle="Systems = machine plus gun and hose for RFE; turnkey rigs for the demo profile">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[0, 1, 2].map((i) => (
            <NumberField key={i} label={`Year ${i + 1} ${profile.unitLabelPlural}`} value={profile.financials.unitVolume[i]} onChange={(v) => setVolume(i as 0 | 1 | 2, v)} />
          ))}
          <NumberField label="Blended ASP ($)" value={profile.financials.asp} onChange={(v) => setFin('asp', v)} />
          <NumberField label="Gross margin (%)" value={profile.financials.grossMargin} onChange={(v) => setFin('grossMargin', v)} percent />
          <NumberField label="Attach revenue / unit ($)" value={profile.financials.attachRevenuePerUnit} onChange={(v) => setFin('attachRevenuePerUnit', v)} />
          <NumberField label="Attach margin (%)" value={profile.financials.attachMargin} onChange={(v) => setFin('attachMargin', v)} percent />
          <NumberField label="Recurring / installed unit ($)" value={profile.financials.recurringRevenuePerUnit} onChange={(v) => setFin('recurringRevenuePerUnit', v)} />
          <NumberField label="Recurring margin (%)" value={profile.financials.recurringMargin} onChange={(v) => setFin('recurringMargin', v)} percent />
        </div>
      </Panel>

      <Panel title="Operating costs and funding">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[0, 1, 2].map((i) => (
            <NumberField key={`opex-${i}`} label={`Year ${i + 1} fixed opex ($)`} value={profile.financials.fixedOpex[i]} onChange={(v) => {
              const fixedOpex = [...profile.financials.fixedOpex] as [number, number, number];
              fixedOpex[i] = v;
              setFin('fixedOpex', fixedOpex);
            }} />
          ))}
          {[0, 1, 2].map((i) => (
            <NumberField key={`mktg-${i}`} label={`Year ${i + 1} marketing ($)`} value={profile.financials.marketingSpend[i]} onChange={(v) => setMarketing(i as 0 | 1 | 2, v)} />
          ))}
          <NumberField label="Working capital ($)" value={profile.financials.workingCapital} onChange={(v) => setFin('workingCapital', v)} />
          <NumberField label="Capex ($)" value={profile.financials.capex} onChange={(v) => setFin('capex', v)} />
          <NumberField label="Funding raise ($)" value={profile.financials.fundingRaise} onChange={(v) => setFin('fundingRaise', v)} />
        </div>
      </Panel>

      <Panel title="Goals and market">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <NumberField label="Year 1 leads target" value={profile.goals.pipelineTarget} onChange={(v) => setGoals('pipelineTarget', v)} />
          <NumberField label="Target CAC ($)" value={profile.goals.targetCac} onChange={(v) => setGoals('targetCac', v)} />
          <NumberField label="US contractors" value={profile.market.usContractors} onChange={(v) => setMarket('usContractors', v)} />
          <NumberField label="Annual purchase rate (%)" value={profile.market.annualPurchaseRate} onChange={(v) => setMarket('annualPurchaseRate', v)} percent />
          <NumberField label="Replacement units / yr" value={profile.market.replacementUnits} onChange={(v) => setMarket('replacementUnits', v)} />
          <NumberField label="SAM share (%)" value={profile.market.samShare} onChange={(v) => setMarket('samShare', v)} percent />
          <div className="col-span-2">
            <TextField label="North-star metric" value={profile.goals.northStar} onChange={(v) => setGoals('northStar', v)} />
          </div>
          <div className="col-span-2">
            <TextField label="Conversion action" value={profile.goals.conversionAction} onChange={(v) => setGoals('conversionAction', v)} />
          </div>
        </div>
      </Panel>

      <Panel title="Offer" subtitle="Package and channel editing lives in the raw JSON editor above">
        <div className="space-y-2">
          {profile.packages.map((pkg) => (
            <div key={pkg.name} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#131314]/70 px-4 py-3">
              <div>
                <span className="text-xs font-medium text-white">{pkg.name}</span>
                <span className="ml-2 text-[11px] text-[#8E959C]">{pkg.platform}</span>
              </div>
              <Badge tone="gold">${pkg.price.toLocaleString()}</Badge>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
};
