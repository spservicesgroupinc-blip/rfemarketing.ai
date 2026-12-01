/**
 * Imports the Python research agent's dataset into BrandPilot seed files.
 *
 *   node scripts/import-research.mjs
 *
 * Reads  ../spray_foam_research_agent (sibling of this repo)
 * Writes src/data/research/spray-foam-2026.json
 *        src/data/ventures/ridgeline.json
 *
 * The app never reads the Python project at runtime; these JSON files are the
 * source of truth once committed. RFE's own venture profile is hand-authored
 * in src/data/ventures/rfe.json from the live RFE site, not generated here.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const agentRoot = path.resolve(repoRoot, '..', 'spray_foam_research_agent');
const AS_OF = '2026-12-01';

if (!fs.existsSync(agentRoot)) {
  console.error(`Research agent not found at ${agentRoot}`);
  process.exit(1);
}

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const writeJson = (p, data) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  console.log(`wrote ${path.relative(repoRoot, p)}`);
};

// --- Competitors -----------------------------------------------------------
const ROLE_MAP = {
  "Touch 'n Seal / Convenience Products": 'adjacent',
  'Power Adhesives': 'adjacent',
  'Gusmer (Now Part of Graco)': 'adjacent',
  'Foam Equipment & Consulting Group': 'adjacent',
};

const db = readJson(path.join(agentRoot, 'data', 'competitors.json'));
const competitors = db.competitors.map((c) => ({
  id: c.id,
  slug: c.slug,
  name: c.name,
  category: c.category,
  role: c.category === 'material_supplier' ? 'supplier' : ROLE_MAP[c.name] ?? 'direct',
  isSelf: false,
  website: c.website ?? '',
  headquarters: c.headquarters ?? '',
  knownFor: c.known_for ?? '',
  keyProducts: c.key_products ?? [],
  metrics: c.metrics ?? {},
  metricConfidence: Object.fromEntries(Object.keys(c.metrics ?? {}).map((k) => [k, 'estimated'])),
  swot: {
    strengths: c.swot?.strengths ?? [],
    weaknesses: c.swot?.weaknesses ?? [],
    opportunities: c.swot?.opportunities ?? [],
    threats: c.swot?.threats ?? [],
  },
  researchNotes: c.research_notes ?? [],
  dataSources: c.data_sources ?? [],
  asOf: AS_OF,
  updatedAt: c.updated_at ?? '',
}));

// RFE is the app owner's own record. Specs and prices are sourced from the live
// RFE site (rfefoamequipment.vercel.app / github.com/spservicesgroupinc-blip/rfefoamequipment).
// Anything the site does not publish stays `unverified` rather than invented.
const RFE_SELF = {
  id: 'rfe-foam-equipment',
  slug: 'rfe-foam-equipment',
  name: 'RFE Foam Equipment',
  category: 'equipment_manufacturer',
  role: 'direct',
  isSelf: true,
  website: 'https://rfefoamequipment.vercel.app',
  headquarters: 'Family-owned shop, United States (location not published)',
  knownFor:
    'Direct-from-shop spray foam equipment: RH500 hydraulic proportioner, air machine, air-purge gun, 2:1 transfer pump, heated hose, stocked parts and a repair bay that services RFE and major brands.',
  keyProducts: [
    'RH500 Hydraulic Machine ($18,999 — 3,000 PSI, 45 lb/min, 310 ft heated hose)',
    'RFE Air Machine ($7,500 — 25 lb/min, 2,000 PSI, 210 ft hose)',
    'RFE Air-Purge Spray Gun ($895 — 3,500 PSI, rebuild under 10 min)',
    'RFE 2:1 Pneumatic Transfer Pump (6.5 GPM, 304 stainless / PTFE)',
    'RFE 100 ft Heated Hose ($1,950 — 3/8 in, 3,500 PSI)',
    'Complete Commercial Spray Rig Package (quoted)',
    'Parts, rebuilds, proportioner calibration, emergency dispatch',
  ],
  metrics: {
    company_size: 2,
    years_in_business: 1,
    geographic_coverage: 5,
    product_range: 5,
    price_positioning: 9,
    output_rate: 9,
    max_pressure_rating: 9,
    temperature_control: 7,
    portability: 7,
    warranty_terms: 5,
    dealer_network_size: 3,
    training_and_support: 7,
    digital_presence: 4,
    customer_satisfaction: 5,
  },
  metricConfidence: {
    company_size: 'estimated',
    years_in_business: 'estimated',
    geographic_coverage: 'unverified',
    product_range: 'verified',
    price_positioning: 'verified',
    output_rate: 'verified',
    max_pressure_rating: 'verified',
    temperature_control: 'verified',
    portability: 'verified',
    warranty_terms: 'unverified',
    dealer_network_size: 'estimated',
    training_and_support: 'verified',
    digital_presence: 'estimated',
    customer_satisfaction: 'unverified',
  },
  swot: {
    strengths: [
      'Published direct pricing 55–80% below comparable Graco/Carlisle list prices',
      'Serviceable design: side-mounted pumps, gun rebuild under 10 minutes',
      'Stocked wear parts with same-day shipping and a repair bay for major brands',
      'Every machine wet-tested under full thermal load before shipment',
      'Live comparison pages against Graco A-25, Reactor 3 H-30 PRO, Fusion FX, ST1, Xcelerator',
    ],
    weaknesses: [
      'No published warranty term, reviews, or installed base yet',
      'Single direct channel; no dealer network for local demos',
      'Transfer pump and complete rig package prices not published',
    ],
    opportunities: [
      'Warranty and customer-satisfaction gaps are the market’s two largest unmet needs',
      'Repair and parts revenue from contractors who already own other brands',
      'Price-led comparison content captures high-intent search at low cost',
    ],
    threats: [
      'Incumbents can discount or bundle to neutralize the price wedge',
      'Low-price equipment carries a category-wide trust penalty on Reddit',
      'Unproven reliability claims until the first fleet has spray hours',
    ],
  },
  researchNotes: [
    'Source: RFE site equipment catalog, comparison pages and service sections, retrieved 2026-12-01.',
    'Warranty terms, rig package price and transfer pump price are not published; do not quote them as fact.',
  ],
  dataSources: [
    'https://rfefoamequipment.vercel.app/',
    'https://rfefoamequipment.vercel.app/compare/rh500-vs-graco-reactor-3-h-30-pro',
    'https://rfefoamequipment.vercel.app/compare/rfe-air-machine-vs-graco-a-25',
  ],
  asOf: AS_OF,
  updatedAt: `${AS_OF}T00:00:00.000Z`,
};

// --- Findings --------------------------------------------------------------
const cacheDir = path.join(agentRoot, 'data', 'research_cache');
const findings = [];
for (const dir of fs.readdirSync(cacheDir)) {
  const dirPath = path.join(cacheDir, dir);
  if (!fs.statSync(dirPath).isDirectory()) continue;
  for (const file of fs.readdirSync(dirPath)) {
    if (!file.startsWith('finding_') || !file.endsWith('.json')) continue;
    const f = readJson(path.join(dirPath, file));
    findings.push({
      id: `${dir}-${file.replace(/^finding_|\.json$/g, '')}`,
      competitor: f.competitor,
      type: f.finding_type ?? 'other',
      content: f.content,
      sourceUrl: f.source_url ?? '',
      sourceTitle: f.source_title ?? '',
      retrievedAt: f.saved_at ?? '',
    });
  }
}
findings.sort((a, b) => a.competitor.localeCompare(b.competitor));

const themes = findings
  .filter((f) => f.competitor === 'Market Themes')
  .map((f) => ({
    title: f.content.split(':')[0],
    detail: f.content,
    sourceUrl: f.sourceUrl,
  }));

const priceAnchors = [
  { label: 'RFE Air Machine vs Graco Reactor A-25', low: 7500, high: 20970, note: 'Machine only; RFE publishes a $13,470 saving (64%).' },
  { label: 'RFE RH500 vs Graco Reactor 3 H-30 PRO', low: 18999, high: 42370, note: 'RFE publishes a $23,371 saving (55%).' },
  { label: 'Air-purge gun: RFE vs Fusion FX / Carlisle ST1', low: 895, high: 4150, note: 'ST1 kit $3,800; Fusion FX $4,150.' },
  { label: '100 ft heated hose: RFE vs Graco Xcelerator', low: 1950, high: 9560, note: '300 ft run: $5,850 vs $28,680.' },
  { label: 'Entry turnkey rigs (market)', low: 35995, high: 69900, note: 'SprayEZ entry pricing and independent builder band from the research report.' },
];

writeJson(path.join(repoRoot, 'src', 'data', 'research', 'spray-foam-2026.json'), {
  id: 'spray-foam-2026',
  name: 'Spray foam equipment — Dec 2026',
  industry: 'Spray foam insulation equipment',
  asOf: AS_OF,
  competitors: [RFE_SELF, ...competitors],
  findings,
  themes,
  priceAnchors,
  updatedAt: `${AS_OF}T00:00:00.000Z`,
});

// --- Ridgeline demo venture -------------------------------------------------
const vp = readJson(path.join(agentRoot, 'config', 'venture_profile.json'));
writeJson(path.join(repoRoot, 'src', 'data', 'ventures', 'ridgeline.json'), {
  id: 'ridgeline',
  brandId: 'demo',
  companyName: vp.company_name,
  legalName: vp.legal_name,
  isDemo: true,
  workingName: vp.working_name,
  businessModel: vp.business_model,
  stage: vp.stage,
  location: vp.location,
  founded: vp.founded,
  category: vp.category,
  oneLiner: vp.one_liner,
  positioning: vp.positioning,
  serviceRegion: vp.service_region,
  unitLabel: 'rig',
  unitLabelPlural: 'rigs',
  targetSegments: vp.target_segments,
  differentiators: vp.differentiators,
  warranty: vp.warranty,
  packages: vp.packages,
  priceBand: { ...vp.price_band, note: vp.price_band.note ?? '' },
  attachServices: vp.attach_services,
  team: vp.team,
  budget: { year1Marketing: vp.budget.year1_marketing, channelMix: vp.budget.channel_mix },
  goals: {
    year1Units: vp.goals.year1_units,
    year3Units: vp.goals.year3_units,
    northStar: vp.goals.north_star,
    conversionAction: vp.goals.conversion_action,
    pipelineTarget: vp.goals.year1_pipeline_target,
    targetCac: vp.goals.target_cac,
    targetNps: vp.goals.target_nps,
  },
  voiceOfCustomer: {
    quotes: vp.voice_of_customer.quotes,
    painPhrases: vp.voice_of_customer.pain_phrases,
    avoidPhrases: vp.voice_of_customer.avoid_phrases,
  },
  market: {
    usContractors: vp.market.us_contractors,
    annualPurchaseRate: vp.market.annual_purchase_rate,
    replacementUnits: vp.market.replacement_units,
    samShare: vp.market.sam_share,
    attachMultiplier: 1.25,
    assumptionNote: vp.market.assumption_note,
  },
  financials: {
    unitVolume: vp.financials.unit_volume,
    asp: vp.financials.asp,
    grossMargin: vp.financials.gross_margin,
    attachRevenuePerUnit: vp.financials.attach_revenue_per_unit,
    attachMargin: vp.financials.attach_margin,
    recurringRevenuePerUnit: vp.financials.recurring_revenue_per_installed_rig,
    recurringMargin: vp.financials.recurring_margin,
    fixedOpex: vp.financials.fixed_opex,
    marketingSpend: vp.financials.marketing_spend,
    headcount: vp.financials.headcount,
    workingCapital: vp.financials.working_capital,
    capex: vp.financials.capex,
    fundingRaise: vp.financials.funding_raise,
    warrantyReservePct: vp.financials.warranty_reserve_pct,
    useOfFunds: [
      { name: 'Working capital and inventory', amount: 550000, note: 'Drum stock, hoses, and two builds in progress' },
      { name: 'Team', amount: 620000, note: 'Lead builder, service tech, sales/estimator, parts coordinator' },
      { name: 'Facility and capex', amount: 260000, note: '6,000 sq ft leasehold, two build bays, tools, delivery equipment' },
      { name: 'Launch marketing', amount: 200000, note: 'Channel plan in the marketing plan' },
      { name: 'Warranty and service reserve', amount: 160000, note: '3-year labor-inclusive warranty, funded up front' },
      { name: 'G&A, legal, insurance', amount: 140000, note: 'Entity, contracts, product liability, DOT compliance' },
      { name: 'Contingency', amount: 320000, note: 'Supply delays, build overruns, slower ramp' },
    ],
  },
  assumptions: vp.assumptions,
  narrative: {},
  updatedAt: `${AS_OF}T00:00:00.000Z`,
});

console.log(`competitors: ${competitors.length + 1} (incl. RFE self), findings: ${findings.length}`);
