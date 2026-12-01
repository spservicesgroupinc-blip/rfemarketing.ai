import type { VentureProfile } from '../schemas/strategy';

/**
 * Deterministic three-year venture model.
 * Port of MarketingStrategist._build_model in the Python research agent.
 * The LLM never touches these numbers.
 */

const round = (value: number, decimals = 2): number => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

export interface ModelYear {
  year: number;
  units: number;
  unitRevenue: number;
  attachRevenue: number;
  recurringRevenue: number;
  revenue: number;
  grossProfit: number;
  grossMargin: number;
  fixedOpex: number;
  marketing: number;
  opex: number;
  ebitda: number;
  ebitdaMargin: number;
  installedBase: number;
  cac: number;
  headcount: number;
}

export interface SensitivityRow {
  scenario: string;
  change: string;
  ebitda: number;
}

export interface UseOfFundsRow {
  name: string;
  amount: number;
  note: string;
}

export interface CashRow {
  year: number;
  ebitda: number;
  cash: number;
}

export interface VentureModel {
  years: ModelYear[];
  contributionPerUnit: number;
  ltv: number;
  breakEvenUnits: number;
  breakEvenRevenue: number;
  tamUnits: number;
  tamEquipment: number;
  tamTotal: number;
  samUnits: number;
  samValue: number;
  somUnits: number;
  somShare: number;
  sensitivity: SensitivityRow[];
  useOfFunds: UseOfFundsRow[];
  cash: CashRow[];
  raiseAmount: number;
  asp: number;
  gm: number;
  unitLabel: string;
  unitLabelPlural: string;
}

export function buildVentureModel(profile: VentureProfile): VentureModel {
  const fin = profile.financials;
  const market = profile.market;
  const { asp, grossMargin: gm } = fin;
  const attach = fin.attachRevenuePerUnit;
  const recurring = fin.recurringRevenuePerUnit;

  const contributionPerUnit =
    asp * gm + attach * fin.attachMargin + recurring * fin.recurringMargin;

  let installed = 0;
  const years: ModelYear[] = fin.unitVolume.map((units, index) => {
    const year = 2027 + index;
    const unitRevenue = units * asp;
    const attachRevenue = units * attach;
    const averageBase = installed + units / 2;
    const recurringRevenue = averageBase * recurring;
    const revenue = unitRevenue + attachRevenue + recurringRevenue;
    const grossProfit =
      unitRevenue * gm +
      attachRevenue * fin.attachMargin +
      recurringRevenue * fin.recurringMargin;
    const opex = fin.fixedOpex[index] + fin.marketingSpend[index];
    const ebitda = grossProfit - opex;
    installed += units;

    return {
      year,
      units,
      unitRevenue: round(unitRevenue),
      attachRevenue: round(attachRevenue),
      recurringRevenue: round(recurringRevenue),
      revenue: round(revenue),
      grossProfit: round(grossProfit),
      grossMargin: revenue ? grossProfit / revenue : 0,
      fixedOpex: fin.fixedOpex[index],
      marketing: fin.marketingSpend[index],
      opex,
      ebitda: round(ebitda),
      ebitdaMargin: revenue ? ebitda / revenue : 0,
      installedBase: installed,
      cac: units ? fin.marketingSpend[index] / units : 0,
      headcount: fin.headcount[index],
    };
  });

  const annualNew = market.usContractors * market.annualPurchaseRate;
  const totalUnits = annualNew + market.replacementUnits;
  const tamEquipment = totalUnits * asp;
  const tamTotal = tamEquipment * market.attachMultiplier;
  const samUnits = totalUnits * market.samShare;
  const samValue = samUnits * asp;
  const somUnits = fin.unitVolume[2];
  const somShare = samUnits ? somUnits / samUnits : 0;

  const ltv = contributionPerUnit + 3 * recurring * fin.recurringMargin;
  const year3Opex = fin.fixedOpex[2] + fin.marketingSpend[2];
  const breakEvenUnits = year3Opex / contributionPerUnit;
  const breakEvenRevenue = year3Opex / years[2].grossMargin;

  const baseEbitda = years[2].ebitda;
  const volumeSwing = somUnits * 0.2 * contributionPerUnit;
  const sensitivity: SensitivityRow[] = [
    {
      scenario: 'Base case',
      change: `${somUnits} ${profile.unitLabelPlural}, ${Math.round(gm * 100)}% gross margin`,
      ebitda: round(baseEbitda),
    },
    {
      scenario: 'Volume −20%',
      change: `${Math.round(somUnits * 0.8)} ${profile.unitLabelPlural}`,
      ebitda: round(baseEbitda - volumeSwing),
    },
    {
      scenario: 'Gross margin −3 pts',
      change: `${Math.round((gm - 0.03) * 100)}% unit gross margin`,
      ebitda: round(baseEbitda - years[2].unitRevenue * 0.03),
    },
    {
      scenario: 'Price −5%',
      change: `ASP $${Math.round(asp * 0.95).toLocaleString('en-US')}`,
      ebitda: round(baseEbitda - years[2].unitRevenue * 0.05),
    },
    {
      scenario: 'Volume +20%',
      change: `${Math.round(somUnits * 1.2)} ${profile.unitLabelPlural}`,
      ebitda: round(baseEbitda + volumeSwing),
    },
  ];

  const raiseAmount = fin.fundingRaise;
  let cash = raiseAmount - fin.capex - fin.workingCapital;
  const cashRows: CashRow[] = years.map((year) => {
    cash += year.ebitda;
    return { year: year.year, ebitda: year.ebitda, cash: round(cash) };
  });

  return {
    years,
    contributionPerUnit: round(contributionPerUnit),
    ltv: round(ltv),
    breakEvenUnits: round(breakEvenUnits, 1),
    breakEvenRevenue: round(breakEvenRevenue),
    tamUnits: round(totalUnits),
    tamEquipment: round(tamEquipment),
    tamTotal: round(tamTotal),
    samUnits: round(samUnits),
    samValue: round(samValue),
    somUnits,
    somShare,
    sensitivity,
    useOfFunds: fin.useOfFunds,
    cash: cashRows,
    raiseAmount,
    asp,
    gm,
    unitLabel: profile.unitLabel,
    unitLabelPlural: profile.unitLabelPlural,
  };
}
