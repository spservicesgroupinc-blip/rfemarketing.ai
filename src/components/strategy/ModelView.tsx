import React from 'react';
import { Download } from 'lucide-react';
import type { VentureModel } from '../../services/businessModel';
import type { VentureProfile } from '../../schemas/strategy';
import { downloadTextFile } from '../../utils/download';
import { money, num, pct } from '../../utils/format';
import { ActionButton, KpiCard, Panel } from '../research/ui';

function DataTable({ headers, rows }: { headers: (string | number)[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="text-[10px] uppercase tracking-wider text-[#7A8087]">
            {headers.map((h, i) => (
              <th key={i} scope="col" className="pb-2 pr-4 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-white/[0.06]">
              {row.map((cell, j) => (
                <td key={j} className="py-2.5 pr-4 align-top text-[#C4C7C5]">{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const ModelView: React.FC<{ profile: VentureProfile; model: VentureModel }> = ({ profile, model }) => {
  const [y1, y2, y3] = model.years;

  const exportCsv = () => {
    const header = 'year,units,unit_revenue,attach_revenue,recurring_revenue,total_revenue,gross_profit,opex,ebitda,cac';
    const rows = model.years.map((y) =>
      [y.year, y.units, y.unitRevenue, y.attachRevenue, y.recurringRevenue, y.revenue, y.grossProfit, y.opex, y.ebitda, Math.round(y.cac)].join(',')
    );
    downloadTextFile(`${profile.id}-model.csv`, [header, ...rows].join('\n'), 'text/csv');
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Year 3 revenue" value={money(y3.revenue)} note={`${y1.revenue === 0 ? '' : `${money(y1.revenue)} in year one`}`} />
        <KpiCard label="Year 3 EBITDA" value={money(y3.ebitda)} note={pct(y3.ebitdaMargin)} />
        <KpiCard label="Break-even" value={`${num(model.breakEvenUnits)} ${model.unitLabelPlural}`} note={`${money(model.breakEvenRevenue)} of revenue`} />
        <KpiCard label="Raise" value={money(model.raiseAmount)} note={`${money(model.cash[2].cash)} cash at end of year three`} />
      </div>

      <Panel
        title="Three-year P&L"
        subtitle="Computed from the venture inputs. The AI never generates these numbers."
        actions={<ActionButton onClick={exportCsv}><Download className="h-3.5 w-3.5" /> CSV</ActionButton>}
      >
        <DataTable
          headers={['Year', model.unitLabelPlural, 'Unit revenue', 'Attach', 'Recurring', 'Revenue', 'Gross profit', 'Opex + mktg', 'EBITDA']}
          rows={model.years.map((y) => [
            y.year,
            y.units,
            money(y.unitRevenue),
            money(y.attachRevenue),
            money(y.recurringRevenue),
            money(y.revenue),
            money(y.grossProfit),
            money(y.opex),
            money(y.ebitda),
          ])}
        />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Unit economics">
          <DataTable
            headers={['Metric', 'Value']}
            rows={[
              ['Blended ASP', money(model.asp)],
              ['Unit gross margin', pct(model.gm, 0)],
              [`Contribution per ${model.unitLabel}`, money(model.contributionPerUnit)],
              ['3-year LTV', money(model.ltv)],
              ['Year 1 CAC', money(y1.cac)],
              ['Year 3 CAC', money(y3.cac)],
              ['LTV / CAC (year 1)', `${(model.ltv / y1.cac).toFixed(1)}x`],
              ['LTV / CAC (year 3)', `${(model.ltv / y3.cac).toFixed(1)}x`],
              ['Headcount', model.years.map((y) => y.headcount).join(' → ')],
            ]}
          />
        </Panel>

        <Panel title="Market sizing" subtitle={profile.market.assumptionNote}>
          <DataTable
            headers={['Layer', model.unitLabelPlural, 'Value']}
            rows={[
              ['TAM — US purchases', num(model.tamUnits), money(model.tamTotal)],
              [`SAM — ${profile.serviceRegion}`, num(model.samUnits), money(model.samValue)],
              [`SOM — year 3 (${pct(model.somShare)} of SAM)`, num(model.somUnits), money(model.somUnits * model.asp)],
            ]}
          />
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Cash">
          <DataTable
            headers={['Year', 'EBITDA', 'Ending cash']}
            rows={model.cash.map((row) => [row.year, money(row.ebitda), money(row.cash)])}
          />
        </Panel>
        <Panel title={`Use of funds (${money(model.raiseAmount)})`}>
          <DataTable
            headers={['Use', 'Amount', 'Share']}
            rows={model.useOfFunds.map((u) => [u.name, money(u.amount), pct(u.amount / model.raiseAmount, 0)])}
          />
        </Panel>
      </div>

      <Panel title="Sensitivity — year three EBITDA" subtitle="Volume ±20%, gross margin −3 points, price −5%">
        <DataTable
          headers={['Scenario', 'Change', 'EBITDA', 'Margin']}
          rows={model.sensitivity.map((s) => [s.scenario, s.change, money(s.ebitda), pct(s.ebitda / y3.revenue)])}
        />
      </Panel>

      <Panel title="Assumptions" subtitle="Low-confidence inputs should be replaced with measured values before external use">
        <DataTable
          headers={['Assumption', 'Value', 'Basis', 'Confidence']}
          rows={profile.assumptions.map((a) => [a.name, a.value, a.basis, a.confidence])}
        />
      </Panel>
    </div>
  );
};
