import { gapAnalysis, rankCompetitors } from './analysisEngine';
import { buildVentureModel, type VentureModel } from './businessModel';
import { skillsForSection } from './skillSelector';
import {
  CATEGORY_LABELS,
  METRIC_LABELS,
  type Competitor,
  type MetricKey,
} from '../schemas/research';
import type { PlanDoc, PlanSection, VentureProfile } from '../schemas/strategy';
import { money, num, pct } from '../utils/format';

/**
 * Plan renderer. All figures come from the deterministic model and analysis
 * engine; the venture's `narrative` content pack supplies the prose. Nothing
 * here calls an LLM, so a regenerated plan always matches the inputs.
 */

type Narrative = Record<string, unknown>;

const text = (n: Narrative, key: string, fallback: string): string => {
  const value = n[key];
  return typeof value === 'string' && value.trim() ? value : fallback;
};

const list = <T,>(n: Narrative, key: string, fallback: T[]): T[] => {
  const value = n[key];
  return Array.isArray(value) && value.length > 0 ? (value as T[]) : fallback;
};

function table(headers: (string | number)[], rows: (string | number)[][]): string {
  return [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ].join('\n');
}

const bullets = (items: (string | number)[]): string => items.map((i) => `- ${i}`).join('\n');

const numbered = (items: string[]): string => items.map((i, idx) => `${idx + 1}. ${i}`).join('\n');

interface Ctx {
  profile: VentureProfile;
  model: VentureModel;
  competitors: Competitor[];
  asOf: string;
}

const topCompetitors = (ctx: Ctx, count = 10) =>
  rankCompetitors(ctx.competitors.filter((c) => !c.isSelf)).slice(0, count);

const gapsFor = (ctx: Ctx) => gapAnalysis(ctx.competitors.filter((c) => !c.isSelf));

const unitsOf = (ctx: Ctx, value: number) => `${num(value)} ${ctx.profile.unitLabelPlural}`;

// ---------------------------------------------------------------------------
// Marketing plan
// ---------------------------------------------------------------------------

export function renderMarketingPlan(ctx: Ctx): PlanSection[] {
  const { profile: p, model: m } = ctx;
  const n = p.narrative as Narrative;
  const y1 = m.years[0];
  const y3 = m.years[2];
  const budget = p.budget.year1Marketing;
  const gaps = gapsFor(ctx);
  const biggestGaps = Object.entries(gaps.gaps)
    .sort((a, b) => b[1].gap - a[1].gap)
    .slice(0, 3);

  const sections: PlanSection[] = [];

  const push = (id: string, title: string, body: string[]) =>
    sections.push({ id, title, markdown: body.join('\n\n'), generatedBy: 'template', skillIds: skillsForSection(id), sourceRefs: [], updatedAt: ctx.asOf });

  push('summary', '1. Executive summary', [
    `## 1. Executive summary`,
    '**Three big bets**',
    numbered(
      list(n, 'bets', [
        `Win on the clearest measured gap: ${biggestGaps.map(([metric]) => METRIC_LABELS[metric as MetricKey].toLowerCase()).join(', ')}.`,
        `Make the offer easy to buy: ${p.differentiators[0] ?? 'published specs, pricing and support'}.`,
        'Build distribution through partners and proof before scaling paid acquisition.',
      ])
    ),
    `**90-day priorities:** ${text(n, 'priorities90', 'Lock the offer and pricing, ship the acquisition foundation, and close the first customers.')}`,
    `**12-month outcome:** ${unitsOf(ctx, p.goals.year1Units)} delivered, ${money(y1.revenue)} revenue, CAC at or below ${money(p.goals.targetCac)}.`,
  ]);

  push('frame', '2. Strategic frame', [
    `## 2. Strategic frame`,
    `**Category claim:** ${p.category || p.oneLiner}.`,
    `**ICP in one sentence:** ${p.positioning}`,
    `**Market-quality gate.** ${text(n, 'marketGate', 'The purchase is infrequent but the problem is expensive, so marketing must be present at the moment of intent and must compound proof between purchases.')}`,
    `**Business-model logic.** ${text(n, 'businessLogic', `${p.unitLabelPlural === 'rigs' ? 'Unit' : 'Equipment'} sales produce the gross profit; attach and recurring service smooth the lumpiness and raise lifetime value.`)} Year-one marketing is ${pct(budget / y1.revenue)} of revenue, falling to ${pct(m.years[2].marketing / y3.revenue)} by year three.`,
    `**Brand voice non-negotiables:** ${list(n, 'brandVoice', [] as { attribute: string }[]).map((v) => v.attribute.toLowerCase()).join(', ') || 'direct, technical, accountable'}. Avoid: ${p.voiceOfCustomer.avoidPhrases.join(', ') || 'hype and unverifiable claims'}.`,
  ]);

  push('current', '3. Current state', [
    `## 3. Current state`,
    `**Stage:** ${text(n, 'currentStage', `${p.stage}. No measured channel economics yet.`)}`,
    `**Team:** ${text(n, 'currentTeam', p.team.map((t) => `${t.role} (${t.status})`).join('; '))}`,
    `**Budget:** ${money(budget)} for year one, allocated in section 4.`,
    table(
      ['Capability', 'Score (0-5)', 'Why'],
      list(n, 'capabilities', [
        { capability: 'Positioning', score: '4', why: 'Clear wedge against a documented market gap' },
        { capability: 'Proof', score: '1', why: 'Customer evidence still being built' },
        { capability: 'Paid media', score: '1', why: 'No historical CAC' },
      ]).map((c) => [c.capability, c.score, c.why])
    ),
    `**What is missing and blocks the plan:** ${text(n, 'currentMissing', 'Baseline conversion data and customer proof.')}`,
  ]);

  push('acquisition', '4. Acquisition', [
    `## 4. Acquisition`,
    `Year-one budget: **${money(budget)}**.`,
    table(
      ['Channel', 'Share', 'Budget', 'Job'],
      p.budget.channelMix.map((c) => [c.channel, pct(c.share, 0), money(budget * c.share), c.note])
    ),
    bullets(list(n, 'channelMechanics', p.budget.channelMix.map((c) => `**${c.channel} (${pct(c.share, 0)}).** ${c.note}.`))),
    `**Deliberately not doing:** ${text(n, 'notDoing', 'Broad awareness spend and channels that cannot be measured at this deal size.')}`,
  ]);

  push('activation', '5. Activation', [
    `## 5. Activation`,
    `Conversion action: **${p.goals.conversionAction}**. Year-one target: ${num(p.goals.pipelineTarget)} leads to ${unitsOf(ctx, p.goals.year1Units)}.`,
    numbered(list(n, 'activationSteps', ['Qualify the opportunity.', 'Quote in writing with line items and lead time.', 'Deliver and start up with the crew.', 'Schedule 30/60/90-day check-ins.'])),
    `**Activation metrics:** ${text(n, 'activationMetrics', 'Response time, quote-to-order rate, days to delivery, review completion.')}`,
  ]);

  push('retention', '6. Retention', [
    `## 6. Retention`,
    text(n, 'retentionIntro', 'The sale is the start of a service relationship; retention is where the economics improve.'),
    bullets(list(n, 'retentionMoves', ['Preventive maintenance plan.', 'Priority parts for installed customers.', 'Regular check-ins with a named contact.'])),
    `**Churn prevention:** ${text(n, 'churnPrevention', 'Missed service triggers a call; repeat failures get a root-cause fix.')}`,
  ]);

  push('referral', '7. Referral', [
    `## 7. Referral`,
    bullets(list(n, 'referralMoves', ['Customer referral credit paid on delivery.', 'Partner referrals with co-branded material.', 'Review request at every check-in.'])),
    `**Target:** ${text(n, 'referralTarget', 'A growing share of pipeline from partners and referrals.')}`,
  ]);

  push('revenue', '8. Revenue', [
    `## 8. Revenue`,
    table(
      ['Package', 'Price', 'Platform', 'Built for'],
      p.packages.map((pkg) => [pkg.name, money(pkg.price), pkg.platform, pkg.target])
    ),
    table(['Item', 'Price', 'Notes'], p.attachServices.map((a) => [a.name, money(a.price), a.note])),
    `**Unit economics.** Blended ASP ${money(m.asp)}; unit gross margin ${pct(m.gm, 0)}; contribution per ${m.unitLabel} ${money(m.contributionPerUnit)} including attach and first-year recurring. 3-year LTV ${money(m.ltv)}; year-one CAC ${money(y1.cac)}; LTV/CAC ${(m.ltv / y1.cac).toFixed(1)}x.`,
    `**Pricing posture.** ${text(n, 'pricingPosture', 'Hold the published price and sell total cost of ownership, not sticker price.')}`,
    `**Financing.** ${text(n, 'financing', 'Third-party financing as a conversion tool, not a profit center.')}`,
  ]);

  push('roadmap', '9. 90-day roadmap', [
    `## 9. 90-day roadmap`,
    table(
      ['Weeks', 'Theme', 'Moves', 'Owner'],
      list(n, 'roadmap90', [
        { weeks: 'Weeks 1-2', theme: 'Unblock', moves: 'Lock offer, pricing and measurement', owner: 'Founder' },
        { weeks: 'Weeks 3-4', theme: 'Foundation', moves: 'Launch acquisition and tracking', owner: 'Founder' },
        { weeks: 'Weeks 5-8', theme: 'Proof', moves: 'Publish proof and recruit partners', owner: 'Team' },
        { weeks: 'Weeks 9-12', theme: 'Compound', moves: 'Deliver, film, and launch referrals', owner: 'Team' },
      ]).map((r) => [r.weeks, r.theme, r.moves, r.owner])
    ),
  ]);

  push('outlook', '10. 12-month outlook', [
    `## 10. 12-month outlook`,
    table(
      ['Quarter', p.unitLabelPlural, 'Milestone', 'Marketing focus'],
      list(n, 'outlook', [
        { quarter: 'Q1', units: '—', milestone: 'Foundation live', focus: 'Measurement' },
        { quarter: 'Q2', units: '—', milestone: 'First proof published', focus: 'Search and proof' },
        { quarter: 'Q3', units: '—', milestone: 'Referral motion live', focus: 'Referral and retention' },
        { quarter: 'Q4', units: '—', milestone: `CAC at or below ${money(p.goals.targetCac)}`, focus: 'Compound' },
      ]).map((r) => [r.quarter, r.units, r.milestone, r.focus])
    ),
    `**What changes when volume grows:** ${text(n, 'outlookChange', 'Add service capacity before adding spend; scale paid channels only while CAC holds.')}`,
  ]);

  push('ideas', '11. Tactical idea bank', [
    `## 11. Tactical idea bank`,
    table(
      ['Idea', 'Stage', 'When', 'Why / kill criterion'],
      list(n, 'ideas', [
        { idea: 'Comparison content', stage: 'Acquisition', when: 'Now', why: 'High-intent buyers; kill if no qualified leads in 90 days' },
        { idea: 'Customer proof series', stage: 'Acquisition', when: 'Q2', why: 'Compounds across sales, ads and onboarding' },
        { idea: 'Referral program', stage: 'Referral', when: 'Q2', why: 'Contractors trust other contractors' },
      ]).map((i) => [i.idea, i.stage, i.when, i.why])
    ),
    `**Skipped on purpose:** ${text(n, 'skipped', 'Channels that cannot be measured or do not reach this buyer.')}`,
  ]);

  push('measurement', '12. Measurement and open decisions', [
    `## 12. Measurement and open decisions`,
    `**North-star metric:** ${p.goals.northStar}.`,
    `**Leading indicators:** ${text(n, 'leadingIndicators', 'Qualified leads, quote turnaround, close rate, CAC by channel, reviews.')}`,
    `**Cadence:** weekly pipeline and spend review; monthly channel review; quarterly repositioning check against the research workspace.`,
    `**Open decisions:**`,
    numbered(list(n, 'openDecisions', ['CAC is unproven until the first full quarter of spend.', 'Close rate is an assumption until enough quotes exist to measure it.'])),
  ]);

  push('sources', '13. Appendix: sources', [
    `## 13. Appendix: sources`,
    bullets([
      `Competitor scores and gaps: BrandPilot research workspace (${ctx.competitors.filter((c) => !c.isSelf).length} market competitors, 14 weighted metrics).`,
      'Contractor demand signals: captured r/sprayfoam and industry findings in the research workspace.',
      `Venture inputs: ${p.companyName} venture profile, updated ${p.updatedAt.slice(0, 10) || 'not recorded'}. All forward-looking figures are planning assumptions.`,
      'Skill frameworks: product-marketing, marketing-plan, pricing, offers, sales-enablement.',
    ]),
  ]);

  return sections;
}

// ---------------------------------------------------------------------------
// Business plan
// ---------------------------------------------------------------------------

export function renderBusinessPlan(ctx: Ctx): PlanSection[] {
  const { profile: p, model: m } = ctx;
  const n = p.narrative as Narrative;
  const [y1, y2, y3] = m.years;
  const top = topCompetitors(ctx);
  const gaps = gapsFor(ctx);
  const biggestGaps = Object.entries(gaps.gaps)
    .sort((a, b) => b[1].gap - a[1].gap)
    .slice(0, 2);

  const sections: PlanSection[] = [];
  const push = (id: string, title: string, body: string[]) =>
    sections.push({ id, title, markdown: body.join('\n\n'), generatedBy: 'template', skillIds: skillsForSection(id), sourceRefs: [], updatedAt: ctx.asOf });

  push('summary', '1. Executive summary', [
    `## 1. Executive summary`,
    `${p.companyName} — ${p.oneLiner}`,
    `**The problem.** ${text(n, 'problem', 'Buyers face high prices and weak after-sale support, and a failure stops the crew from earning.')}`,
    `**The market.** Roughly ${num(m.tamUnits)} ${p.unitLabelPlural} a year in the US (new and replacement), about ${money(m.tamTotal)} including attach and service. The serviceable market is about ${num(m.samUnits)} ${p.unitLabelPlural} and ${money(m.samValue)}. Year-three volume of ${m.somUnits} is ${pct(m.somShare)} of that SAM.`,
    `**The model.** Blended ${money(m.asp)} ASP with attach and recurring service. Year-three revenue ${money(y3.revenue)} at ${pct(y3.grossMargin)} gross margin and ${pct(y3.ebitdaMargin)} EBITDA.`,
    `**The ask.** ${money(m.raiseAmount)} to fund inventory, the first team, the facility, launch marketing and reserves. Break-even at about ${num(m.breakEvenUnits)} ${p.unitLabelPlural} a year, with ${money(m.cash[2].cash)} of cash at the end of year three.`,
    `**Why now.** ${text(n, 'whyNow', 'Distribution is consolidating and the largest measured gaps are after-sale support and satisfaction, which a focused entrant can serve.')}`,
  ]);

  push('company', '2. Company overview', [
    `## 2. Company overview`,
    `**Legal entity:** ${p.legalName || p.companyName}  \n**Location:** ${p.location}  \n**Stage:** ${p.stage}  \n**Founded:** ${p.founded}`,
    `**Mission:** ${text(n, 'mission', p.oneLiner)}`,
    `**Values:**\n${bullets(list(n, 'values', p.differentiators.slice(0, 4)))}`,
  ]);

  push('problem', '3. Problem and solution', [
    `## 3. Problem and solution`,
    numbered(list(n, 'pains', p.voiceOfCustomer.quotes.map((q) => `"${q.quote}" — ${q.source}`))),
    table(
      ['Pain', `${p.companyName} response`, 'Proof point'],
      list(n, 'solutionRows', p.differentiators.slice(0, 4).map((d) => ({ pain: 'Buyer pain', response: d, proof: p.warranty || 'Published terms' }))).map((r) => [r.pain, r.response, r.proof])
    ),
    `**Why incumbents have not closed this gap.** ${text(n, 'incumbentGap', 'Incumbent economics reward volume and low-touch distribution, which leaves after-sale service under-served.')}`,
  ]);

  push('market', '4. Market analysis', [
    `## 4. Market analysis`,
    table(
      ['Layer', `${p.unitLabelPlural} / year`, 'Value', 'Method'],
      [
        ['TAM — US purchases', num(m.tamUnits), money(m.tamTotal), `${num(p.market.usContractors)} contractors × ${pct(p.market.annualPurchaseRate, 0)} annual purchase rate + ${num(p.market.replacementUnits)} replacements; × ${money(m.asp)} ASP × ${p.market.attachMultiplier} for attach and service`],
        [`SAM — ${p.serviceRegion}`, num(m.samUnits), money(m.samValue), `${pct(p.market.samShare, 0)} of US units`],
        ['SOM — year 3', num(m.somUnits), money(m.somUnits * m.asp), `${pct(m.somShare)} of SAM units`],
      ]
    ),
    `**Segments**`,
    table(['Segment', 'Priority', 'Description', 'Why it matters'], p.targetSegments.map((s) => [s.name, s.priority, s.description, s.why])),
    `**Demand drivers and constraints:** ${text(n, 'demandDrivers', 'Demand follows construction and retrofit activity; constraints are financing, cash flow and component lead times.')}`,
    `*${p.market.assumptionNote}*`,
  ]);

  push('competition', '5. Competitive landscape', [
    `## 5. Competitive landscape`,
    table(
      ['#', 'Competitor', 'Category', 'Score', 'Notable weakness'],
      top.map((row) => {
        const comp = ctx.competitors.find((c) => c.id === row.competitorId);
        return [row.rank, row.competitorName, CATEGORY_LABELS[row.category], row.score0to100.toFixed(1), comp?.swot.weaknesses[0] ?? 'Limited public data'];
      })
    ),
    `**What the scores mean.** The largest unmet needs are ${biggestGaps.map(([metric, gap]) => `${METRIC_LABELS[metric as MetricKey].toLowerCase()} (gap ${gap.gap.toFixed(1)})`).join(' and ')}.`,
    `**Positioning.** ${text(n, 'positioningNote', p.positioning)}`,
    `**Defensibility.** ${text(n, 'defensibility', 'Operational advantages — stocked parts, service history and direct relationships — are hard to fake even without patents.')}`,
  ]);

  push('product', '6. Product and offer', [
    `## 6. Product and offer`,
    table(
      ['Package', 'Price', 'Platform', 'Includes', 'Target'],
      p.packages.map((pkg) => [pkg.name, money(pkg.price), pkg.platform, pkg.includes, pkg.target])
    ),
    table(['Item', 'Price', 'Note'], p.attachServices.map((a) => [a.name, money(a.price), a.note])),
    `**Warranty.** ${text(n, 'warrantyNote', p.warranty || 'Terms to be published.')}`,
    `**Build and test process.** ${text(n, 'buildProcess', 'Assembly, documented testing and a signed quality record before delivery.')}`,
    `**Roadmap:** ${text(n, 'roadmap', 'Publish missing commercial terms, then extend the offer and service programs.')}`,
  ]);

  push('marketing', '7. Marketing and sales', [
    `## 7. Marketing and sales`,
    bullets([
      `**Budget:** ${money(p.budget.year1Marketing)} in year one (${pct(p.budget.year1Marketing / y1.revenue)} of revenue).`,
      `**Funnel:** ${num(p.goals.pipelineTarget)} leads to ${unitsOf(ctx, p.goals.year1Units)}.`,
      `**CAC:** ${money(y1.cac)} year one, falling to ${money(y3.cac)} by year three. LTV/CAC ${(m.ltv / y1.cac).toFixed(1)}x at launch, ${(m.ltv / y3.cac).toFixed(1)}x by year three.`,
      `**Sales motion:** ${p.goals.conversionAction}, consultative and spec-driven.`,
    ]),
  ]);

  push('operations', '8. Operations', [
    `## 8. Operations`,
    `**Facility:** ${text(n, 'facility', 'Assembly, test and service space sized to the first two years.')}`,
    `**Build model:** ${text(n, 'buildModel', 'Assemble and test in-house; outsource fabrication where it does not affect quality.')}`,
    `**Supply chain:** ${text(n, 'supplyChain', 'Dual-source critical components and hold buffer stock of wear parts.')}`,
    `**Service:** ${text(n, 'serviceModel', 'Documented repair turnaround, parts availability and preventive maintenance.')}`,
    `**Quality:** ${text(n, 'quality', 'Test every unit and review failures monthly by component.')}`,
    table(['Role', 'Owns', 'Timing'], p.team.map((t) => [t.role, t.owns, t.status])),
  ]);

  push('financials', '9. Financial plan', [
    `## 9. Financial plan`,
    table(['Assumption', 'Value', 'Basis', 'Confidence'], p.assumptions.map((a) => [a.name, a.value, a.basis, a.confidence])),
    table(
      ['Year', p.unitLabelPlural, 'Unit revenue', 'Attach', 'Recurring', 'Total revenue', 'Gross profit', 'Opex + marketing', 'EBITDA'],
      m.years.map((y) => [y.year, y.units, money(y.unitRevenue), money(y.attachRevenue), money(y.recurringRevenue), money(y.revenue), money(y.grossProfit), money(y.opex), money(y.ebitda)])
    ),
    `**Unit economics.** Contribution per ${m.unitLabel} ${money(m.contributionPerUnit)}; 3-year LTV ${money(m.ltv)}; year-one CAC ${money(y1.cac)}; LTV/CAC ${(m.ltv / y1.cac).toFixed(1)}x.`,
    `**Break-even.** About ${num(m.breakEvenUnits)} ${p.unitLabelPlural} a year, or ${money(m.breakEvenRevenue)} of revenue at the year-three gross margin.`,
    table(['Year', 'EBITDA', 'Ending cash'], m.cash.map((row) => [row.year, money(row.ebitda), money(row.cash)])),
    table(['Use', 'Amount', 'Share', 'Detail'], m.useOfFunds.map((u) => [u.name, money(u.amount), pct(u.amount / m.raiseAmount, 0), u.note])),
    table(['Scenario', 'Change', 'EBITDA', 'Margin'], m.sensitivity.map((s) => [s.scenario, s.change, money(s.ebitda), pct(s.ebitda / y3.revenue)])),
    `**Financing plan.** ${text(n, 'financingPlan', `${money(m.raiseAmount)} seed to fund the plan; equipment financing offered to customers through a third party.`)}`,
  ]);

  push('risks', '10. Risks and mitigations', [
    `## 10. Risks and mitigations`,
    table(
      ['Risk', 'Likelihood', 'Impact', 'Mitigation'],
      list(n, 'risks', [
        { risk: 'Acquisition cost above plan', likelihood: 'Medium', impact: 'High', mitigation: 'Partner-led pipeline and strict channel kill criteria' },
        { risk: 'Supply delays', likelihood: 'Medium', impact: 'High', mitigation: 'Buffer stock and honest lead times' },
        { risk: 'Key-person dependency', likelihood: 'Medium', impact: 'High', mitigation: 'Documented procedures and cross-training' },
      ]).map((r) => [r.risk, r.likelihood, r.impact, r.mitigation])
    ),
  ]);

  push('milestones', '11. Milestones', [
    `## 11. Milestones`,
    table(
      ['Quarter', 'Commercial', 'Operational', 'Marketing'],
      list(n, 'milestones', [
        { quarter: 'Q1', commercial: 'First orders', operational: 'Facility and test process live', marketing: 'Acquisition foundation' },
        { quarter: 'Q2', commercial: 'First deliveries', operational: 'Service process documented', marketing: 'Proof and partners' },
        { quarter: 'Year 2', commercial: `${y2.units} ${p.unitLabelPlural}, ${money(y2.revenue)}`, operational: 'Second service capacity', marketing: 'Referral share grows' },
        { quarter: 'Year 3', commercial: `${y3.units} ${p.unitLabelPlural}, ${money(y3.revenue)}`, operational: 'Break-even', marketing: 'Category position' },
      ]).map((r) => [r.quarter, r.commercial, r.operational, r.marketing])
    ),
  ]);

  push('appendix', '12. Appendix: method and sources', [
    `## 12. Appendix: method and sources`,
    bullets([
      '**Competitor data:** research workspace, 14 weighted metrics. Scores are relative, not audited financials.',
      '**Demand signals:** captured r/sprayfoam and industry findings with source URLs and retrieval dates.',
      '**Financials:** deterministic model inside BrandPilot. Change the venture inputs and regenerate; the document always matches the model.',
    ]),
    '**What this plan is not:** audited market research, a substitute for customer interviews, or a guarantee. Replace low-confidence assumptions with measured values before using it externally.',
  ]);

  return sections;
}

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------

/** Brand Brain-style context document for a venture (`.agents/product-marketing.md`). */
export function renderVentureContext(profile: VentureProfile, competitors: Competitor[]): string {
  const n = profile.narrative as Narrative;
  const ranked = rankCompetitors(competitors.filter((c) => !c.isSelf)).slice(0, 5);
  const gaps = gapAnalysis(competitors.filter((c) => !c.isSelf));
  const biggestGaps = Object.entries(gaps.gaps).sort((a, b) => b[1].gap - a[1].gap).slice(0, 3);

  return [
    '# Product Marketing Context',
    '',
    `**Company:** ${profile.companyName}  `,
    `**Last updated:** ${new Date().toISOString().slice(0, 10)}  `,
    `**Status:** ${profile.isDemo ? 'Demo profile — not RFE' : 'Real venture, generated from the live RFE site and research workspace'}`,
    '',
    '## Product Overview',
    `**One-liner:** ${profile.oneLiner}`,
    `**Category:** ${profile.category}`,
    `**Business model:** ${profile.businessModel.replace(/_/g, ' ')}; ${profile.priceBand.entry.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}–${profile.priceBand.high.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })} offer band plus attach and recurring service.`,
    `**Positioning:** ${profile.positioning}`,
    '',
    '## Target Audience',
    table(['Segment', 'Priority', 'Description', 'Why it matters'], profile.targetSegments.map((s) => [s.name, s.priority, s.description, s.why])),
    '',
    '## Problems & Pain Points',
    `**Core problem:** ${text(n, 'problem', 'High prices and weak after-sale support.')}`,
    `**What it costs them:** ${text(n, 'costOfProblem', 'Lost crew revenue and schedule damage.')}`,
    `**Emotional tension:** ${text(n, 'emotionalTension', 'Fear of an expensive mistake and of being abandoned after the sale.')}`,
    `**Why alternatives fall short:**\n${bullets(list(n, 'whyAlternatives', ['Dealer channels add margin.', 'Used equipment hides damage.']))}`,
    '',
    '## Competitive Landscape',
    `**Direct:** ${text(n, 'competitiveDirect', 'Equipment manufacturers and distributors')}`,
    bullets(ranked.map((r) => `**${r.competitorName}** (${CATEGORY_LABELS[r.category]}, ${r.score0to100.toFixed(1)}/100)`)),
    `**Market gaps the research identified:**`,
    bullets(biggestGaps.map(([metric, gap]) => `${METRIC_LABELS[metric as MetricKey]}: gap ${gap.gap.toFixed(1)} (best: ${gap.bestCompetitor} at ${gap.bestCompetitorValue}/10)`)),
    '',
    '## Differentiation',
    bullets(profile.differentiators),
    `**How we do it differently:** ${text(n, 'differentiationHow', 'One accountable supplier for product, parts and service.')}`,
    `**Why customers choose us:** ${text(n, 'differentiationChoose', 'Better value and support that answers.')}`,
    '',
    '## Objections',
    table(['Objection', 'Response'], list(n, 'objections', [] as { objection: string; response: string }[]).map((o) => [o.objection, o.response])),
    `**Anti-persona:** ${text(n, 'antiPersona', 'Buyers who need a national dealer and service contract.')}`,
    '',
    '## Customer Language',
    ...profile.voiceOfCustomer.quotes.map((q) => `> "${q.quote}" — ${q.source}`),
    '',
    `**Words to use:** ${text(n, 'wordsToUse', 'direct, published price, service, parts')}`,
    `**Words to avoid:** ${profile.voiceOfCustomer.avoidPhrases.join(', ')}`,
    '',
    '## Brand Voice',
    table(
      ['Attribute', 'Means', "Doesn't mean", 'Example line'],
      list(n, 'brandVoice', [] as { attribute: string; means: string; doesnt: string; example: string }[]).map((v) => [v.attribute, v.means, v.doesnt, v.example])
    ),
    `**Terms we own:** ${text(n, 'termsWeOwn', 'direct, tested, stocked parts')}`,
    '',
    '## Proof Points',
    `**Metrics:** ${text(n, 'proofMetrics', 'Published prices and service turnaround times')}`,
    `**Customers:** ${text(n, 'proofCustomers', 'First customer cohort to be documented')}`,
    `**Testimonials:** ${text(n, 'testimonial', 'None published yet')}`,
    table(['Theme', 'Proof'], list(n, 'valueThemes', [] as { theme: string; proof: string }[]).map((v) => [v.theme, v.proof])),
    '',
    '## Goals',
    `**Business goal:** ${profile.goals.year1Units} ${profile.unitLabelPlural} in year one, ${profile.goals.year3Units} by year three.`,
    `**North star:** ${profile.goals.northStar}`,
    `**Conversion action:** ${profile.goals.conversionAction}`,
    `**Targets:** ${num(profile.goals.pipelineTarget)} leads, CAC under ${money(profile.goals.targetCac)}, NPS ${profile.goals.targetNps}.`,
    '',
  ].join('\n');
}

export function buildPlanDoc(
  profile: VentureProfile,
  kind: 'marketing' | 'business',
  competitors: Competitor[]
): PlanDoc {
  const ctx: Ctx = {
    profile,
    model: buildVentureModel(profile),
    competitors,
    asOf: new Date().toISOString(),
  };
  const sections = kind === 'marketing' ? renderMarketingPlan(ctx) : renderBusinessPlan(ctx);
  return {
    id: `plan-${profile.id}-${kind}`,
    ventureId: profile.id,
    kind,
    title: `${profile.companyName} — ${kind === 'marketing' ? '12-Month Marketing Plan' : 'Business Plan'}`,
    asOf: ctx.asOf,
    model: 'deterministic',
    sections,
    modelSnapshot: ctx.model as unknown as Record<string, unknown>,
    assumptions: profile.assumptions,
    createdAt: ctx.asOf,
    updatedAt: ctx.asOf,
  };
}

export function planDocToMarkdown(doc: PlanDoc): string {
  const company = doc.title.split(' — ')[0];
  return [
    `# ${doc.kind === 'marketing' ? 'Marketing Plan' : 'Business Plan'}`,
    `## ${company}`,
    '',
    `**Prepared:** ${doc.asOf.slice(0, 10)}  `,
    '**Basis:** competitive research and a deterministic venture model. Forward-looking figures are labelled planning assumptions.',
    '',
    ...sectionsToMarkdown(doc.sections),
  ].join('\n');
}

function sectionsToMarkdown(sections: PlanSection[]): string[] {
  return sections.map((s) => s.markdown);
}

// ---------------------------------------------------------------------------
// HTML export (clean, printable document — not the app's dark UI theme)
// ---------------------------------------------------------------------------

const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(text: string): string {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>')
    .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>');
}

export function markdownToHtmlDocument(markdown: string, title: string, subtitle: string): string {
  const lines = markdown.split('\n');
  const body: string[] = [];
  let index = 0;

  while (index < lines.length) {
    const stripped = lines[index].trim();
    if (!stripped || stripped === '---') {
      index += 1;
      continue;
    }

    if (stripped.startsWith('|')) {
      const tableLines: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith('|')) {
        tableLines.push(lines[index].trim());
        index += 1;
      }
      const rows = tableLines
        .filter((row) => !/^\|[\s:\-|]+\|$/.test(row))
        .map((row) => row.replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim()));
      if (rows.length) {
        const [header, ...data] = rows;
        body.push('<div class="table-wrap"><table><thead><tr>');
        body.push(...header.map((c) => `<th>${inline(c)}</th>`));
        body.push('</tr></thead><tbody>');
        for (const row of data) {
          body.push('<tr>');
          body.push(...row.map((c) => `<td>${inline(c)}</td>`));
          body.push('</tr>');
        }
        body.push('</tbody></table></div>');
      }
      continue;
    }

    if (stripped.startsWith('#')) {
      const level = stripped.length - stripped.replace(/^#+/, '').length;
      const text = stripped.slice(level).trim();
      body.push(`<h${Math.min(level, 4)}>${inline(text)}</h${Math.min(level, 4)}>`);
      index += 1;
      continue;
    }

    if (/^[-*] /.test(stripped)) {
      const items: string[] = [];
      while (index < lines.length && /^[-*] /.test(lines[index].trim())) {
        items.push(`<li>${inline(lines[index].trim().slice(2))}</li>`);
        index += 1;
      }
      body.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    if (/^\d+\. /.test(stripped)) {
      const items: string[] = [];
      while (index < lines.length && /^\d+\. /.test(lines[index].trim())) {
        items.push(`<li>${inline(lines[index].trim().replace(/^\d+\. /, ''))}</li>`);
        index += 1;
      }
      body.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    body.push(`<p>${inline(stripped).replace(/ {2}$/, '<br>')}</p>`);
    index += 1;
  }

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  :root{--ink:#101828;--muted:#5b6474;--line:#e4e7ec;--soft:#f8fafc;--accent:#c2410c}
  *{box-sizing:border-box}
  body{margin:0;color:var(--ink);background:#fff;font-family:"Segoe UI",system-ui,-apple-system,Helvetica,Arial,sans-serif;line-height:1.62;font-size:16px}
  .page{max-width:900px;margin:0 auto;padding:56px 32px 96px}
  .cover{border-bottom:3px solid var(--ink);padding-bottom:28px;margin-bottom:40px}
  .eyebrow{font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:var(--accent);font-weight:700;margin-bottom:10px}
  h1{font-size:36px;line-height:1.15;letter-spacing:-.02em;margin:0 0 10px}
  .subtitle{font-size:17px;color:var(--muted)}
  h2{font-size:24px;margin:44px 0 14px;padding-top:18px;border-top:1px solid var(--line)}
  h3{font-size:18px;margin:26px 0 10px}
  p{margin:0 0 14px}
  ul,ol{margin:0 0 16px;padding-left:22px}
  li{margin-bottom:6px}
  .table-wrap{overflow-x:auto;margin:18px 0 22px;border:1px solid var(--line);border-radius:10px}
  table{width:100%;border-collapse:collapse;font-size:13px}
  th{background:var(--soft);text-align:left;padding:10px 12px;border-bottom:1px solid var(--line);font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
  td{padding:10px 12px;border-bottom:1px solid var(--line);vertical-align:top}
  tr:last-child td{border-bottom:none}
  code{background:var(--soft);padding:2px 5px;border-radius:4px;font-size:13px}
  a{color:var(--accent)}
  .footer{margin-top:56px;padding-top:18px;border-top:1px solid var(--line);font-size:12px;color:var(--muted)}
  @media print{body{font-size:11pt}.page{max-width:none;padding:0}h2{page-break-after:avoid}.table-wrap{page-break-inside:avoid}@page{margin:18mm 16mm}}
  @media (max-width:640px){.page{padding:32px 18px 64px}h1{font-size:28px}h2{font-size:21px}}
</style></head>
<body><div class="page">
<header class="cover"><div class="eyebrow">BrandPilot Strategy</div><h1>${escapeHtml(title)}</h1><div class="subtitle">${escapeHtml(subtitle)}</div></header>
${body.join('\n')}
<div class="footer">Generated deterministically in BrandPilot from the venture profile and research workspace. Financial figures are planning assumptions, not forecasts.</div>
</div></body></html>`;
}
