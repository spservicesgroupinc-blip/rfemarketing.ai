import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gapAnalysis,
  rankCompetitors,
  scoreCompetitor,
} from './analysisEngine';
import { buildVentureModel } from './businessModel';
import {
  MARKET_COMPETITORS,
  RFE_SELF_COMPETITOR,
  SPRAY_FOAM_WORKSPACE,
} from '../data/research';
import { RFE_VENTURE, RIDGELINE_VENTURE } from '../data/ventures';

const closeTo = (actual: number, expected: number, tolerance = 0.1) => {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${actual} to be within ${tolerance} of ${expected}`
  );
};

test('seed dataset matches the research agent inventory', () => {
  assert.equal(SPRAY_FOAM_WORKSPACE.competitors.length, 26);
  assert.equal(MARKET_COMPETITORS.length, 25);
  assert.equal(SPRAY_FOAM_WORKSPACE.findings.length, 10);
  assert.equal(
    MARKET_COMPETITORS.filter((c) => c.category === 'material_supplier').length,
    4
  );
  assert.equal(
    MARKET_COMPETITORS.filter((c) => c.category !== 'material_supplier').length,
    21
  );
  assert.ok(RFE_SELF_COMPETITOR?.isSelf);
});

test('competitive ranking matches the Python parity fixture', () => {
  const ranked = rankCompetitors(MARKET_COMPETITORS);
  const expected: [string, number][] = [
    ['Graco Inc.', 85.9],
    ['NCFI Polyurethanes', 73.0],
    ['IDI - Insulation Distributors Inc.', 72.8],
    ['Huntsman Building Solutions (Demilec + Icynene-Lapolla)', 71.9],
    ['Spray Foam Systems (ProPAK)', 70.9],
    ['Polyurethane Machinery Corporation (PMC)', 66.4],
    ['Carlisle Fluid Technologies (Binks IntelliSpray)', 66.3],
    ['SprayEZ Spray Equipment and Coatings', 65.1],
  ];
  expected.forEach(([name, score], index) => {
    assert.equal(ranked[index].competitorName, name);
    closeTo(ranked[index].score0to100, score);
    assert.equal(ranked[index].rank, index + 1);
  });
});

test('gap analysis matches the Python parity fixture', () => {
  const gaps = gapAnalysis(MARKET_COMPETITORS);
  closeTo(gaps.totalOpportunity, 13.0);
  closeTo(gaps.gaps.warranty_terms.gap, 3.0);
  closeTo(gaps.gaps.customer_satisfaction.gap, 2.0);
});

test('missing metrics score neutral 5 and RFE scores without changing market parity', () => {
  assert.ok(RFE_SELF_COMPETITOR);
  const sparse = { ...RFE_SELF_COMPETITOR, metrics: {} as typeof RFE_SELF_COMPETITOR.metrics };
  assert.equal(scoreCompetitor(sparse).score0to100, 50);
  const withSelf = rankCompetitors([...MARKET_COMPETITORS, RFE_SELF_COMPETITOR]);
  assert.equal(withSelf.length, 26);
  assert.ok(withSelf.some((row) => row.isSelf));
  assert.equal(withSelf[0].competitorName, 'Graco Inc.');
});

test('Ridgeline business model matches the Python parity fixture', () => {
  const model = buildVentureModel(RIDGELINE_VENTURE);
  const [y1, y2, y3] = model.years;
  assert.equal(y1.revenue, 1111200);
  assert.equal(y1.ebitda, -679040);
  assert.equal(y1.cac, 12500);
  assert.equal(y2.revenue, 3013600);
  assert.equal(y2.ebitda, -424760);
  assert.equal(y3.revenue, 5555600);
  assert.equal(y3.ebitda, 152800);
  closeTo(model.breakEvenUnits, 54, 1);
  assert.equal(model.contributionPerUnit, 28525);
  assert.equal(model.ltv, 34195);
  assert.equal(model.raiseAmount, 2250000);
  assert.equal(model.cash[2].cash, 489000);
  assert.equal(model.tamUnits, 2000);
  closeTo(model.ltv / y1.cac, 2.7, 0.05);
});

test('RFE model is internally consistent and crosses break-even in year three', () => {
  const model = buildVentureModel(RFE_VENTURE);
  const [y1, y2, y3] = model.years;
  assert.equal(y1.units, 36);
  assert.equal(y3.units, 150);
  assert.ok(y1.ebitda < 0, 'year one should be an investment year');
  assert.ok(y3.ebitda > 0, 'year three should be profitable in the planning case');
  assert.ok(model.breakEvenUnits < 150);
  assert.ok(model.cash.every((row) => row.cash > 0), 'raise should fund the plan');
  const mix = RFE_VENTURE.budget.channelMix.reduce((sum, c) => sum + c.share, 0);
  closeTo(mix, 1, 0.001);
  const packageMix = RFE_VENTURE.packages.reduce((sum, p) => sum + p.mix, 0);
  closeTo(packageMix, 1, 0.001);
  const funds = model.useOfFunds.reduce((sum, row) => sum + row.amount, 0);
  assert.equal(funds, model.raiseAmount);
});

test('sensitivity scenarios move EBITDA in the expected direction', () => {
  const model = buildVentureModel(RFE_VENTURE);
  const base = model.sensitivity.find((s) => s.scenario === 'Base case');
  const down = model.sensitivity.find((s) => s.scenario === 'Volume −20%');
  const up = model.sensitivity.find((s) => s.scenario === 'Volume +20%');
  assert.ok(base && down && up);
  assert.ok(down.ebitda < base.ebitda);
  assert.ok(up.ebitda > base.ebitda);
});
