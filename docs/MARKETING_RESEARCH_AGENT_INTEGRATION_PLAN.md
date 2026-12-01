# Adding the Research & Marketing Strategy Agent to BrandPilot

> **Status update (2026-12-01):** the MVP in this plan is **implemented** — research and strategy workspaces, deterministic engines with parity tests, RFE as the real default venture, Ridgeline as a labelled demo, and the 53-skill library. See `IMPLEMENTATION_STATUS.md` for shipped files, verification results and the remaining slices (Brand Brain sync, campaign handoff, LLM narrative pass, GAS sync).

**Status:** Proposal for review
**Date:** 2026-12-01
**Repo:** `rfemarketing.ai` (BrandPilot)
**Goal:** Make BrandPilot run the whole loop — research the market, decide the strategy, produce the content — without leaving the app.

---

## 0. TL;DR

BrandPilot today is a strong **content factory**: a Brand Brain, a knowledge base, and a 3-stage hooks → script → critic pipeline for Reels, ads, and captions. It has no market context and no strategy layer.

The spray foam research agent is the inverse: a strong **market intelligence** asset (25 scored competitors, Reddit demand signals, gap analysis) with a Python CLI and no UI, no content loop, and no persistence beyond files.

This plan adds two workspaces to BrandPilot:

| Mode | Job | Primary output |
|---|---|---|
| **Create** (existing) | Make on-brand content | Reels, ads, captions |
| **Research** (new) | Know the market | Competitor scorecard, SWOT, gaps, findings, market report |
| **Strategy** (new) | Decide what to do | Positioning, 12-month marketing plan, business plan, financial model |

The connective tissue is a shared **Venture Profile** and an upgraded **Brand Brain**. Research feeds strategy; strategy feeds the existing content pipeline.

**Recommended shape of the build:**

1. Port the Python deterministic engines (scoring, gap analysis, financial model) to TypeScript. The LLM writes narrative, never numbers.
2. Vendor the 53 MIT-licensed marketing skills, index them, and retrieve 2–4 per task. Do not inject all 53.
3. Run agents as bounded, validated tool-calling loops (max 8 steps) with a diff-and-confirm step before any write.
4. Keep the current persistence model (localStorage first, GAS optional) and extend it; do not add a database for v1.
5. Seed with the 25-competitor spray foam dataset, RFE as the self-competitor, and two venture profiles: **RFE** (real) and **Ridgeline** (demo).

**Critical product decision:** the business plan we generated is for **Ridgeline Spray Systems**, a hypothetical new rig builder. BrandPilot is **RFE Foam Equipment's** app. These are different companies. The app must never present the Ridgeline plan as RFE's plan. Ship both profiles, label them clearly, and make RFE the default.

**Effort:** 8–10 working days for the MVP; 4–5 weeks for the full scope.

---

## 1. What exists today

### 1.1 BrandPilot architecture

| Layer | Current implementation | Implication for this work |
|---|---|---|
| Frontend | React 19 + Vite, single-page, dark Material-style theme | Add modes/screens; no router today, so a `mode` state is enough |
| Server | `server.ts` (Express): OpenRouter proxy, model catalog, image/video jobs, static hosting | Reuse `/api/openrouter/chat`; add skill and search endpoints |
| AI | OpenRouter, server-side key; optional GAS gateway | Agents can use the same transport and model settings |
| Context | `BrandBrainSchema` in `src/schemas/brandPilot.ts`; `buildSharedSystemPrompt` | Extend Brand Brain; reuse the prompt/guardrail pattern |
| Retrieval | TF-IDF chunking over `KnowledgeDoc`s in `src/utils/retrieval.ts` | Reuse for skill selection and research retrieval |
| Pipeline | `runGenerationPipeline` in `src/services/pipelineService.ts` | Agent runner should mirror its retry/validation style |
| Persistence | `localStorage` keys `brandpilot:*` + optional GAS (Sheets/Drive) | Add research/ventures/plans to both, versioned |
| Tests | `node:test` (`src/utils/brandPilot.test.ts`) | Add parity and agent tests with the same runner |

The app is deliberately minimal: one brand, one chat history, one content pipeline. Any addition should preserve that calm.

### 1.2 The research agent assets

From `spray_foam_research_agent/`:

| Asset | Size / shape | Use in BrandPilot |
|---|---|---|
| `data/competitors.json` | 25 competitors, SWOT, 14 metrics, notes, sources | Primary Research dataset |
| `modules/analyzer.py` | 14 weighted metrics, ranking, positioning, gaps | Port to `analysisEngine.ts` |
| `modules/marketing_agent.py` | 75 KB: context, marketing plan, business plan, HTML renderer | Port structure + templates |
| `config/venture_profile.json` | ICP, packages, prices, margins, budget, goals, financials | `VentureProfile` schema + seed |
| `data/research_cache/**` | Reddit/supplier findings with URLs and dates | `Finding` records |
| `data/exports/full_supply_and_demand_report_20261201.md` | Full market report | Seed knowledge doc + Research report |
| `.agents/product-marketing.md` | Positioning, personas, objections, voice | Brand Brain seed / import |
| `.agents/skills/**` | 53 marketing skills, 846 KB, MIT | Vendored skill library |

### 1.3 The gap

- BrandPilot knows **how RFE sounds**, not **what the market looks like**.
- The research agent knows the market, but its outputs are files on a Desktop, not a product.
- Neither connects research to a campaign. A strategist has to copy findings into the composer by hand.
- RFE is **not** in the competitor database, so gap analysis describes the market, not RFE's position.
- The 25-competitor set mixes equipment makers, distributors, and chemical suppliers. Comparing RFE to NCFI or Huntsman is not a like-for-like scorecard.

---

## 2. Product model

```
┌──────────────┐      ┌──────────────┐      ┌──────────────┐
│   RESEARCH   │ ───▶ │   STRATEGY   │ ───▶ │    CREATE    │
│  Know market │      │ Decide plays │      │  Make assets │
└──────────────┘      └──────────────┘      └──────────────┘
       ▲                                           │
       └──────────── performance / feedback ───────┘
```

| Mode | User question | Core screens | Writes to |
|---|---|---|---|
| Research | "Who is winning, where are the gaps, what do buyers say?" | Overview, Competitors, Findings, Reports | Research workspace |
| Strategy | "Who are we for, what do we charge, what do we do for 12 months?" | Venture, Model, Marketing plan, Business plan | Venture + Plan docs + Brand Brain |
| Create | "Make the reel/ad/caption." | Existing chat + deliverable card | Sessions + generated content |

The strategy layer is not a chatbot bolted onto the side. It is a **workflow** with a form, a model, a generated document, and an export. Chat is the assistant inside that workflow.

---

## 3. Architecture decisions

| # | Decision | Recommendation | Why | Rejected alternative |
|---|---|---|---|---|
| 1 | Python vs TypeScript engine | **Port the deterministic logic to TypeScript** | One runtime, one deploy, typed contracts, parity tests. The math is ~450 lines, not a research project. | Express `child_process` Python sidecar: adds a second runtime, file writes, and deployment risk on Cloud Run/AI Studio |
| 2 | Who computes numbers | **Deterministic engine only** | A hallucinated CAC or EBITDA destroys trust in an investor document. The LLM should never do arithmetic. | Let the LLM write the P&L from a prompt |
| 3 | Skills delivery | **Server-read `skills/` + metadata index + top-k retrieval** | 846 KB / ~200k tokens cannot be bundled or injected. Retrieve 2–4 skills per task. | Bundle all skills into the JS bundle; inject all into every prompt |
| 4 | Agent runtime | **Client-orchestrated loop using the existing server AI proxy** | Matches `pipelineService`; no new queue; easy to debug; writes can be confirmed in the UI. | Server-side job queue for v1: more infrastructure than the single-user app needs |
| 5 | Persistence | **Extend localStorage + GAS** | Consistent with the app; fast; offline-capable; no migration of existing users. | New Postgres/Supabase for v1 |
| 6 | Venture model | **Two profiles: RFE (default) and Ridgeline (demo)** | Keeps the real client and the case study separate; proves the engine with known outputs. | One global profile; rewriting Ridgeline as RFE |
| 7 | Self-competitor | **Add RFE with `isSelf: true`** | Gap analysis becomes "RFE vs the market," not "the market vs perfection." | Score RFE nowhere and guess |
| 8 | Web research | **Fixture-first; optional search provider behind a server endpoint** | The captured findings are enough for v1. Live search needs a key, cost controls, and SSRF/prompt-injection handling. | Scrape Reddit in the browser (it already fails with a Chrome lock) |
| 9 | Navigation | **Mode switch in the existing shell** | The app is a single page; a router is unnecessary. Research/Strategy get their own sub-nav. | A separate app or a second sidebar |
| 10 | Tenancy | **Single-tenant first** | RFE is one brand. Multi-user/auth is a Phase 5 concern. | Build auth and orgs before the workflow is proven |

### 3.1 Why not run the Python agent as-is?

It is tempting: `spawn('python', ['main.py', 'marketing', 'all'])` and read the outputs. It would reach parity in a day. But:

- The app's production start is `node server.ts`; there is no guarantee Python or the project files exist in the deployed image.
- The Python agent writes to the filesystem; the app has no writable data directory contract.
- Two sources of truth (Python files vs BrandPilot state) would drift immediately.
- The GAS backend cannot run Python at all.

Use the Python agent during development as a **parity oracle**: generate expected JSON fixtures, then test the TypeScript port against them. Do not ship it.

---

## 4. Data model

All new shapes live in `src/schemas/research.ts` and `src/schemas/strategy.ts`, validated with Zod, matching the app's existing style.

### 4.1 Research

```ts
export const MetricKeySchema = z.enum([
  'company_size', 'years_in_business', 'geographic_coverage', 'product_range',
  'price_positioning', 'output_rate', 'max_pressure_rating', 'temperature_control',
  'portability', 'warranty_terms', 'dealer_network_size', 'training_and_support',
  'digital_presence', 'customer_satisfaction',
]);

export const CompetitorSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string().min(1),
  category: z.enum(['equipment_manufacturer', 'equipment_distributor', 'material_supplier']),
  role: z.enum(['direct', 'adjacent', 'supplier', 'partner']).default('direct'),
  isSelf: z.boolean().default(false),
  website: z.string().default(''),
  headquarters: z.string().default(''),
  knownFor: z.string().default(''),
  keyProducts: z.array(z.string()).default([]),
  metrics: z.record(MetricKeySchema, z.number().min(0).max(10)),
  metricConfidence: z.record(MetricKeySchema, z.enum(['verified', 'estimated', 'unverified'])).default({}),
  swot: z.object({
    strengths: z.array(z.string()).default([]),
    weaknesses: z.array(z.string()).default([]),
    opportunities: z.array(z.string()).default([]),
    threats: z.array(z.string()).default([]),
  }),
  researchNotes: z.array(z.string()).default([]),
  dataSources: z.array(z.string()).default([]),
  asOf: z.string(), // ISO date
  updatedAt: z.string(),
});

export const FindingSchema = z.object({
  id: z.string(),
  competitor: z.string(), // name or 'Market Themes'
  type: z.enum(['pricing', 'product', 'demand_signal', 'support', 'warranty', 'other']),
  content: z.string().min(1),
  sourceUrl: z.string().default(''),
  sourceTitle: z.string().default(''),
  retrievedAt: z.string(),
});

export const ResearchWorkspaceSchema = z.object({
  id: z.string().default('spray-foam-2026'),
  name: z.string(),
  industry: z.string(),
  asOf: z.string(),
  competitors: z.array(CompetitorSchema),
  findings: z.array(FindingSchema),
  themes: z.array(z.object({ title: z.string(), detail: z.string(), sourceUrl: z.string().default('') })),
  priceAnchors: z.array(z.object({ label: z.string(), low: z.number(), high: z.number(), note: z.string().default('') })),
  updatedAt: z.string(),
});
```

**Data rules**

- Metrics are 0–10. Missing metrics score as 5 in the engine (parity with Python) but must be shown as "unverified" in the UI, not as a confident 5.
- `role` keeps the scorecard honest: RFE's direct set is equipment manufacturers/distributors, not chemical suppliers.
- Every finding carries a URL and a retrieval date. The UI shows "as of" and dims anything older than 180 days.
- `isSelf` is unique. RFE's metrics come from the Brand Brain and RFE's published specs; unknown values are `unverified`, not invented.

### 4.2 Strategy

```ts
export const VentureProfileSchema = z.object({
  id: z.string(),
  brandId: z.string().default('primary'),
  companyName: z.string(),
  isDemo: z.boolean().default(false),
  businessModel: z.enum(['rig_builder', 'equipment_manufacturer', 'distributor', 'service']),
  oneLiner: z.string(),
  positioning: z.string(),
  serviceRegion: z.string(),
  targetSegments: z.array(z.object({
    name: z.string(), description: z.string(), priority: z.string(), why: z.string(),
  })),
  differentiators: z.array(z.string()),
  packages: z.array(z.object({
    name: z.string(), price: z.number(), mix: z.number(), platform: z.string(),
    includes: z.string(), target: z.string(),
  })),
  priceBand: z.object({ entry: z.number(), mid: z.number(), high: z.number(), currency: z.string() }),
  budget: z.object({ year1Marketing: z.number(), channelMix: z.array(z.object({ channel: z.string(), share: z.number(), note: z.string() })) }),
  goals: z.object({ year1Units: z.number(), year3Units: z.number(), northStar: z.string(), conversionAction: z.string(), pipelineTarget: z.number(), targetCac: z.number() }),
  financials: z.object({
    unitVolume: z.tuple([z.number(), z.number(), z.number()]),
    asp: z.number(), grossMargin: z.number(), attachRevenuePerUnit: z.number(), attachMargin: z.number(),
    recurringRevenuePerRig: z.number(), recurringMargin: z.number(),
    fixedOpex: z.tuple([z.number(), z.number(), z.number()]),
    marketingSpend: z.tuple([z.number(), z.number(), z.number()]),
    headcount: z.tuple([z.number(), z.number(), z.number()]),
    workingCapital: z.number(), capex: z.number(), fundingRaise: z.number(), warrantyReservePct: z.number(),
  }),
  assumptions: z.array(z.object({ name: z.string(), value: z.string(), basis: z.string(), confidence: z.enum(['High', 'Medium', 'Low', 'Low-Medium']) })),
  updatedAt: z.string(),
});

export const PlanSectionSchema = z.object({
  id: z.string(),
  title: z.string(),
  markdown: z.string(),
  generatedBy: z.enum(['template', 'llm', 'edited']),
  skillIds: z.array(z.string()).default([]),
  sourceRefs: z.array(z.string()).default([]),
  updatedAt: z.string(),
});

export const PlanDocSchema = z.object({
  id: z.string(),
  ventureId: z.string(),
  kind: z.enum(['marketing', 'business']),
  title: z.string(),
  asOf: z.string(),
  model: z.string(),
  sections: z.array(PlanSectionSchema),
  modelSnapshot: z.record(z.string(), z.unknown()),
  assumptions: z.array(z.object({ name: z.string(), value: z.string(), basis: z.string(), confidence: z.string() })),
  createdAt: z.string(),
  updatedAt: z.string(),
});
```

### 4.3 Storage keys and GAS tables

Add to `src/services/storageService.ts`:

```ts
research: 'brandpilot:research:v1',
ventures: 'brandpilot:ventures:v1',
plans:    'brandpilot:plans:v1',
agentRuns:'brandpilot:agentRuns:v1',
```

GAS (additive; old deployments keep working):

| Sheet | Columns | Purpose |
|---|---|---|
| `Ventures` | `id, brandId, name, profileJson, isDemo, updatedAt` | One row per venture |
| `ResearchWorkspaces` | `id, name, dataJson, updatedAt` | One row per dataset (25 competitors + findings) |
| `StrategyDocs` | `id, ventureId, kind, title, sectionsJson, modelSnapshotJson, modelUsed, createdAt, updatedAt` | Plan documents |
| `AgentRuns` | `id, kind, status, stepsJson, tokensIn, tokensOut, createdAt` | Audit and undo |

New actions: `get_research_state`, `save_research_workspace`, `save_venture`, `delete_venture`, `save_strategy_doc`, `delete_strategy_doc`, `save_agent_run`.

`ExportBundleSchema` becomes v2 with optional `ventures`, `research`, `plans`; v1 bundles still import.

### 4.4 Import pipeline

Add `scripts/import-research.mjs`:

```
spray_foam_research_agent/data/competitors.json
  → src/data/research/spray-foam-2026/competitors.json
spray_foam_research_agent/data/research_cache/**/finding_*.json
  → src/data/research/spray-foam-2026/findings.json
spray_foam_research_agent/data/exports/full_supply_and_demand_report_20261201.md
  → src/data/research/spray-foam-2026/market-report.md
spray_foam_research_agent/config/venture_profile.json
  → src/data/ventures/ridgeline.json
.agents/product-marketing.md
  → src/data/brand/rfe-context.md (seed/reference, not runtime)
```

The script:

- camelCases keys and drops nulls.
- Maps `research_notes`/`data_sources` to arrays.
- Assigns `role` with an explicit map (see Appendix B).
- Validates every record with `ResearchWorkspaceSchema` and fails loudly.
- Writes `asOf: "2026-12-01"` and `source: "spray_foam_research_agent"`.

Run it once and commit the JSON. The app never reads the Python folder at runtime.

---

## 5. Deterministic engines

### 5.1 Competitive scoring (`src/services/analysisEngine.ts`)

Port from `modules/analyzer.py` exactly:

| Metric | Weight |
|---|---|
| company_size | 0.08 |
| years_in_business | 0.06 |
| geographic_coverage | 0.10 |
| product_range | 0.10 |
| price_positioning | 0.08 |
| output_rate | 0.06 |
| max_pressure_rating | 0.06 |
| temperature_control | 0.06 |
| portability | 0.05 |
| warranty_terms | 0.06 |
| dealer_network_size | 0.08 |
| training_and_support | 0.07 |
| digital_presence | 0.06 |
| customer_satisfaction | 0.08 |

Normalize to sum 1.0. For each competitor: missing metric = 5, clamp 0–10, weighted sum × 10, round to 2 decimals. Ranking is descending.

Functions:

- `scoreCompetitor(competitor)` → `{ score0to100, metricDetail }`
- `rankCompetitors(competitors)` → sorted rows with rank
- `positioningMatrix(competitors, x = 'price_positioning', y = 'product_range')`
- `gapAnalysis(competitors, target = 10 for all)` → per-metric gap, leader, total opportunity
- `swotSummary(competitor)` → arrays
- `comparativeTable(competitors)` → rows for the UI

**Parity fixtures** (must match to 0.1):

| Rank | Competitor | Score |
|---|---|---|
| 1 | Graco Inc. | 85.9 |
| 2 | NCFI Polyurethanes | 73.0 |
| 3 | IDI – Insulation Distributors | 72.8 |
| 4 | Huntsman Building Solutions | 71.9 |
| 5 | Spray Foam Systems (ProPAK) | 70.9 |
| 6 | PMC | 66.4 |
| 7 | Carlisle Fluid Technologies | 66.3 |
| 8 | SprayEZ | 65.1 |

Gap analysis: total opportunity **13.0**; warranty gap **3.0**; customer satisfaction gap **2.0**.

### 5.2 Business model (`src/services/businessModel.ts`)

Port from `modules/marketing_agent.py`:

- Per year: `rigRevenue = units × asp`; `attachRevenue = units × attachPerUnit`; `recurringRevenue = (installed + units/2) × recurringPerRig`.
- `grossProfit` at each line's margin; `ebitda = grossProfit − fixedOpex − marketing`.
- `cac = marketing / units`; `installed` accumulates.
- `contributionPerRig = asp × gm + attach × attachMargin + recurring × recurringMargin`.
- `ltv = contributionPerRig + 3 × recurring × recurringMargin`.
- `breakEvenUnits = (fixedOpex[y3] + marketing[y3]) / contributionPerRig`.
- `breakEvenRevenue = same opex / grossMargin[y3]`.
- TAM: `contractors × annualPurchaseRate + replacements`; value = units × asp × 1.25.
- SAM = TAM units × samShare. SOM = year-3 units; share = SOM / SAM.
- Cash: `raise − capex − workingCapital + cumulative EBITDA`.
- Sensitivity: volume ±20%, gross margin −3 pts, price −5%.

**Parity fixture** for `src/data/ventures/ridgeline.json`:

| Year | Units | Revenue | EBITDA | CAC |
|---|---|---|---|---|
| 2027 | 12 | $1,111,200 | −$679,040 | $12,500 |
| 2028 | 32 | $3,013,600 | −$424,760 | $6,562 |
| 2029 | 58 | $5,555,600 | $152,800 | $4,310 |

Break-even ~54 rigs/year; raise $2,250,000; ending cash $489,000; contribution $28,525; LTV $34,195; LTV/CAC 2.7x.

If the TS port does not match these exactly, the port is wrong — not the Python.

### 5.3 Plan rendering (`src/services/planRenderer.ts`)

The Python generator is 76 KB of prose and tables. Do not hand-translate it into TSX.

- Store the document skeletons as Markdown/Mustache templates in `src/templates/marketing-plan.md` and `src/templates/business-plan.md`.
- The engine supplies a typed `PlanContext` (profile, model, analysis, findings, skills).
- Tables and numbers are rendered by the engine. Prose placeholders are either static template text (v1) or LLM sections (v2).
- Add a **number guard** for any LLM-written section: extract `$`, `%`, `x`, and comma-grouped numbers; every value must exist in the model/profile/research allowlist (with rounding tolerance). If not, replace with `[NEEDS FACT CHECK]` and fail the section.
- Render to Markdown for editing and HTML for export/print. Reuse the existing dark theme for on-screen; use the clean print stylesheet from the Python business plan for export.

This keeps the plan reproducible while allowing AI polish.

---

## 6. Skills library

### 6.1 Vendoring

Copy the 53 `SKILL.md` files into the repo:

```
skills/
  LICENSE                 # MIT, Copyright (c) 2025 Corey Haines
  ATTRIBUTION.md          # source repo, commit, retrieval date
  pricing/SKILL.md
  marketing-plan/SKILL.md
  ...
```

Add a build step (`scripts/sync-skills.mjs`) that:

- Parses frontmatter (`name`, `description`, `metadata.version`).
- Detects headings and tags.
- Writes `skills/index.json`:
  ```json
  { "id": "pricing", "name": "pricing", "description": "...", "version": "2.1.7",
    "bytes": 18234, "headings": ["Before Starting", "Workflow", "Output Format"],
    "tags": ["pricing", "packaging", "monetization"] }
  ```
- In production, copies `skills/` into `dist/skills/` so Express can read it.

MIT allows commercial use with the notice. Keep `LICENSE` and `ATTRIBUTION.md` in the repo and link them in the Skill Library UI.

### 6.2 Serving

| Endpoint | Returns |
|---|---|
| `GET /api/skills` | `index.json` (metadata only, ~10 KB) |
| `GET /api/skills/:id` | Full markdown + parsed body |

Cache with `Cache-Control: public, max-age=3600` and an in-memory map. Never send the full 846 KB to the client.

### 6.3 Selection and trimming

Do not rely on the LLM to pick skills from 53 descriptions. Use a two-stage selector:

1. **Task rules:** a plan needs `marketing-plan` + `product-marketing`; pricing section adds `pricing` + `offers`; competitor section adds `competitor-profiling`; launch adds `launch`.
2. **Retrieval:** score skill descriptions/headings against the goal with the existing TF-IDF helper; take top 2 beyond the required set.

Then trim each skill to a token budget:

- Keep: "Before Starting", "Workflow", "Output Format", "Guardrails", checklists.
- Drop: long examples, case studies, appendices.
- Max 3,000 tokens per skill, 9,000 total.

If a skill is truncated, tell the model: `[Skill truncated to fit context; core workflow retained.]`

**Important:** skills are methods, not facts. The prompt must say "use this as the method; do not quote it as market data."

---

## 7. Agent design

### 7.1 Two agents, one runtime

| Agent | Role | Primary tools | Output |
|---|---|---|---|
| **Research Agent** | Analyst | list/get competitor, search findings, add/update competitor, add finding, run analysis, optional web search | Updated research workspace + report |
| **Strategist** | fCMO | get Brand Brain, get research summary, get competitor, get skill, compute model, save plan section, propose Brand Brain patch | Marketing plan + business plan |

Both use the same `agentRunner.ts`:

```ts
type AgentStep =
  | { done: false; thought: string; tool: string; args: Record<string, unknown> }
  | { done: true; summary: string };

async function runAgent(input: {
  agent: 'research' | 'strategist';
  goal: string;
  context: AgentContext;
  tools: ToolRegistry;
  transport: LlmTransport;
  maxSteps?: number;      // default 8
  maxTokens?: number;     // default 120k
  onProgress?: (e: AgentProgress) => void;
}): Promise<AgentRunResult>;
```

Loop:

1. Build system prompt: role + Brand Brain (Strategist) + venture profile + research summary + selected skills + guardrails.
2. Ask for exactly one JSON step.
3. Validate with Zod. Unknown tool or bad args → return the error to the model, retry once.
4. Read tools execute immediately. Write tools produce a **diff** and pause for user confirmation.
5. Append a truncated observation (max 4 KB).
6. Stop on `done`, max steps, timeout (90 s), or token budget.

### 7.2 Tool contracts

Read-only:

- `list_competitors({ query?, category?, role? })`
- `get_competitor({ id })`
- `search_findings({ query, competitor? })`
- `get_gap_analysis({ role? })`
- `get_brand_brain({})`
- `get_research_summary({ topN? })`
- `get_skill({ id })`
- `compute_model({ profileId })`

Write (confirm first):

- `add_competitor({ ...competitor })`
- `update_metrics({ id, metrics })`
- `update_swot({ id, category, items })`
- `add_finding({ ...finding })`
- `save_plan_section({ planId, sectionId, markdown })`
- `propose_brand_brain_patch({ patch })`

Optional network (server, guarded):

- `web_search({ query, limit })`
- `fetch_url({ url })` — allowlist, no redirects to private IPs, 1 MB cap, strip scripts.

Every tool returns `{ ok, data }` or `{ ok: false, error }`. The model never sees stack traces.

### 7.3 Guardrails

- **No arithmetic:** the system prompt forbids calculating; the model must call `compute_model` and quote it.
- **Sources or silence:** competitor claims need a finding with URL + date; otherwise `[NEEDS SOURCE]`.
- **No competitor defamation:** comparison claims must be factual, dated, and attributable. The critic checks this for content; the plan generator checks it for reports.
- **Prompt injection:** web content is wrapped in `<untrusted_source>` and explicitly not instructions. Tool output is data.
- **Writes are reversible:** snapshot the workspace before a run; "Undo run" restores it.
- **Cost cap:** 8 steps, 120k tokens, 90 s; show estimated cost before a run; abort cleanly.
- **Model choice:** fast model for tool selection/extraction; premium for narrative; critic model for review. Reuse the existing Settings roles and add an `agentModel` field if needed.

### 7.4 Prompts

Put them in `src/utils/agentPrompts.ts` (not inline in components):

- `buildResearchAgentSystemPrompt(context, skills)`
- `buildStrategistSystemPrompt(brand, venture, researchSummary, skills)`
- `buildAgentUserPrompt(goal, toolCatalog, step)`
- `buildPlanSectionPrompt(section, facts, skill)`
- `buildBrandBrainPatchPrompt(brand, research, plan)`

The Strategist system prompt is the in-app equivalent of `.opencode/agents/marketing-expert.md`:

```
You are the marketing strategist for {brand}. You have the market research database,
the venture's assumptions, and a deterministic financial model.

Rules:
1. Never calculate or invent a number. Call compute_model and quote its output.
2. Every competitor claim needs a sourced finding with a URL and date.
3. Use the selected skills as method, not as quotable market data.
4. If an input is missing, ask for it; do not fill it with a plausible guess.
5. One step at a time. Return only the JSON step object.
```

---

## 8. UI plan

### 8.1 Shell and navigation

`App.tsx` gains `mode: 'create' | 'research' | 'strategy'`, persisted in localStorage. The sidebar gets three top-level rows above "New Chat":

```
[ Create ]   ← existing chat
[ Research ] ← new
[ Strategy ] ← new
```

- In **Create**, the sidebar shows chat history, Brand Brain, Settings (today's behavior).
- In **Research**, it shows Overview, Competitors, Findings, Reports.
- In **Strategy**, it shows Venture, Model, Marketing plan, Business plan, Skills.
- On mobile, the same items live in the existing drawer.
- Add a small mode switch in the header for discoverability; keep the RFE mark and model chip.

Do not add a router. A `mode` + `subview` state is enough and preserves the app's calm.

### 8.2 Research workspace

**Overview**

- KPI row: 25 competitors · 21 equipment records · opportunity score 13.0 · 10 captured findings · as of Dec 1, 2026.
- "Top 5 by score" cards with score bars.
- "Biggest gaps" horizontal bars: warranty 3.0, satisfaction 2.0, etc., each with the leader.
- "What buyers say" — 3 rotating quotes from findings, with source links.
- Primary actions: **Run analysis**, **Generate market report**, **Import JSON**, **Export**.

**Competitors**

- Search, category filter, role filter, sort by score/name/gap.
- Table: rank, name, category chip, role, score bar, weakest metric, as-of.
- Row click opens a drawer:
  - Overview: website, HQ, known for, key products.
  - Metrics: 14 sliders/inputs with confidence badges; "Recalculate."
  - SWOT: four editable lists.
  - Findings: filtered feed.
  - Sources: links with dates.
- RFE row is pinned and labeled **You**.

**Findings**

- Feed with type chips, competitor filter, search, source link, date.
- "Add finding" form (manual) and "Import from URL" (Phase 3).

**Reports**

- List of generated reports with date/model/status.
- Viewer with section nav, Markdown rendering, export MD/HTML/print.
- "Send to Strategy" turns the report into a research summary input.

**Empty states** matter: if no dataset, offer "Load spray foam dataset" and "Import JSON."

### 8.3 Strategy workspace

**Venture**

- Selector: RFE (default) / Ridgeline (Demo) / New.
- Form in collapsible sections: Company, ICP & segments, Offer & pricing, Budget & channels, Goals, Financials, Assumptions.
- Every field has a default, a unit hint, and a confidence badge.
- A persistent banner for demo ventures: "Demo profile — not RFE financials."
- "Financial inputs needed" state for RFE until real numbers are entered; never silently use Ridgeline's.

**Model**

- Live deterministic preview: three-year P&L, unit economics, break-even, cash, sensitivity.
- "What changes this" callouts: volume ±20%, margin −3 pts, price −5%.
- Export CSV/JSON.
- A visible "Assumptions" tab with basis and confidence.

**Marketing plan / Business plan**

- Tab per document.
- Left: section list with status (template / AI / edited).
- Main: rendered section; "Edit" switches to Markdown textarea.
- Actions: Generate all, Regenerate section, Add section, Export MD/HTML, Print, "Create campaign from this section."
- Progress uses the existing `PipelineProgress` pattern with steps: research → model → outline → sections → critic → done.
- Show the model, timestamp, skills used, and sources per section in a footer.

**Skills**

- Searchable grid of 53 skills with description and version.
- Detail drawer with rendered Markdown.
- "Attach to next run" toggle.
- Attribution footer with MIT license link.

### 8.4 Brand Brain changes

Extend `BrandBrainSchema` with optional fields so existing data still validates:

```ts
category: z.string().optional(),
icpSummary: z.string().optional(),
segments: z.array(z.object({ name: z.string(), description: z.string(), priority: z.string() })).optional(),
competitors: z.array(z.object({ name: z.string(), note: z.string() })).optional(),
differentiators: z.array(z.string()).optional(),
objections: z.array(z.object({ objection: z.string(), response: z.string() })).optional(),
customerLanguage: z.object({
  quotes: z.array(z.object({ quote: z.string(), source: z.string() })),
  painPhrases: z.array(z.string()),
  avoidPhrases: z.array(z.string()),
}).optional(),
proofPoints: z.array(z.object({ claim: z.string(), proof: z.string(), source: z.string() })).optional(),
goals: z.object({ northStar: z.string(), conversionAction: z.string() }).optional(),
sourceDoc: z.string().optional(),
```

`buildBrandBrainMarkdown` appends each present block. Absent fields produce no change, so existing prompts and sessions behave identically.

Add two actions:

- **Import product-marketing.md** — parse headings into fields; show a diff before applying.
- **Generate from research** — draft fields from the plan/research with citations; require confirmation.

This is how `.agents/product-marketing.md` becomes a living artifact inside the app instead of a file nobody reads.

### 8.5 Design consistency

- Use the existing tokens: `#131314` background, `#1E1F20` panels, `#E2B74B` gold, `#D91E26` red, `font-display`, `rfe-hairline`.
- New screens should feel like the current empty state: generous spacing, one primary action, no dashboard clutter.
- Tables: sticky header, keyboard focus, `aria-sort`, row action labels.
- Charts: SVG, with a text summary and a table fallback; never color-only.
- Empty/loading/error states for every panel.
- Mobile: single column, drawer nav, tables become cards.

---

## 9. The content loop

This is the part that makes the integration worth more than the sum of its parts.

### 9.1 Strategy → campaign

Each plan initiative (e.g., "Dealer/chemical partner program") gets a **Create campaign** action. It builds a `CampaignBrief`:

```ts
{
  objective: 'Partner-sourced pipeline',
  audience: 'Regional insulation distributors',
  offer: '3% spiff + co-branded demo',
  proof: '48-hour parts promise; 3-year warranty',
  channel: 'partner',
  funnelStage: 'consideration',
  sourcePlanId: 'plan-...',
  sourceSection: 'acquisition',
}
```

The composer receives the brief, shows a chip ("From: Marketing plan — Partner program"), and the Stage 1/2 prompts get an optional `campaignBrief` block. No new pipeline; just a richer prompt.

### 9.2 Research → Brand Brain

- "Use as positioning" on a competitor weakness or gap → proposes a differentiator.
- "Add proof point" on a finding → adds a sourced proof point.
- "Add objection" on a Reddit quote → adds an objection + response.
- All changes show a diff; nothing is auto-applied.

### 9.3 Content → learning (later)

The app already stores `rating` on generated content and `criticScore` in GAS. Phase 5 can add a "Learnings" table to Brand Brain: what was tested, what won, what to stop. That is the feedback arrow in the diagram.

---

## 10. Server and API changes

Keep the Express server thin. It remains a proxy and static host.

| Endpoint | Method | Purpose | Notes |
|---|---|---|---|
| `/api/skills` | GET | Skill index | Reads `skills/index.json`; cache 1 h |
| `/api/skills/:id` | GET | Skill markdown | Path-safe ID allowlist; cache 1 h |
| `/api/research/search` | POST | Optional web search | `TAVILY_API_KEY` or `BRAVE_API_KEY`; rate limit; returns title/url/snippet/date |
| `/api/research/fetch` | POST | Optional URL fetch | Allowlist, 1 MB cap, no private IPs, strip scripts; Phase 3 |
| `/api/health` | GET | Existing | Add `hasSearchKey`, `skillsCount` |

No Python. No new database. No background queue in v1.

**Production asset packaging:** add a Vite `closeBundle` hook (like the existing `copy-unbundled-src-assets`) or a `postbuild` script that copies `skills/` and `src/data/research/` into `dist/`. In dev, read from the repo root.

**Search provider abstraction:**

```ts
interface SearchProvider {
  search(query: string, limit: number): Promise<SearchResult[]>;
}
```

Ship `NullSearchProvider` (returns empty, UI says "live search not configured") and `TavilyProvider`. Never let the browser hold the key.

---

## 11. File map

### New

```
docs/MARKETING_RESEARCH_AGENT_INTEGRATION_PLAN.md   this document
skills/                                            53 SKILL.md + LICENSE + ATTRIBUTION.md
scripts/sync-skills.mjs                            parse frontmatter, build index, copy to dist
scripts/import-research.mjs                        Python exports -> app JSON
src/schemas/research.ts                            competitor, finding, workspace
src/schemas/strategy.ts                            venture, plan, agent run
src/data/research/spray-foam-2026/competitors.json
src/data/research/spray-foam-2026/findings.json
src/data/research/spray-foam-2026/market-report.md
src/data/research/spray-foam-2026/index.ts        typed loader + asOf
src/data/ventures/rfe.json                         RFE profile (financials pending)
src/data/ventures/ridgeline.json                   demo profile from Python
src/services/analysisEngine.ts                     scoring, rank, gaps, positioning
src/services/businessModel.ts                      P&L, unit economics, sensitivity
src/services/planRenderer.ts                       templates -> markdown/html
src/services/researchService.ts                    CRUD, import/export, validation
src/services/strategyService.ts                    plan generation orchestration
src/services/skillRegistry.ts                      fetch index/body, select, trim
src/services/agentRunner.ts                        bounded tool loop
src/services/agentTools.ts                         read/write tool registry
src/services/numberGuard.ts                        numeric claim validation
src/utils/agentPrompts.ts                          research + strategist prompts
src/utils/researchPrompts.ts                       plan section prompts
src/components/research/ResearchWorkspace.tsx
src/components/research/OverviewPanel.tsx
src/components/research/CompetitorTable.tsx
src/components/research/CompetitorDrawer.tsx
src/components/research/FindingsFeed.tsx
src/components/research/GapBars.tsx
src/components/research/PositioningMap.tsx
src/components/strategy/StrategyWorkspace.tsx
src/components/strategy/VentureForm.tsx
src/components/strategy/ModelPreview.tsx
src/components/strategy/PlanViewer.tsx
src/components/strategy/SkillLibrary.tsx
src/components/strategy/AgentRunPanel.tsx
src/components/ModeNav.tsx
src/templates/marketing-plan.md
src/templates/business-plan.md
```

### Modified

```
src/App.tsx                         mode switch, research/strategy state, actions
src/components/Sidebar.tsx          three-mode nav, sub-nav, keep history under Create
src/components/Composer.tsx         campaign brief chip
src/components/BrandBrainModal.tsx  import/generate-from-research, new optional fields
src/schemas/brandPilot.ts           Brand Brain optional fields; ExportBundle v2
src/services/storageService.ts      new keys, GAS calls, v1->v2 migration
src/services/pipelineService.ts     optional campaignBrief passthrough
src/utils/prompts.ts                campaignBrief block; Brand Brain append blocks
src/utils/retrieval.ts              reuse for skill selection; add scored search helper
src/data/defaultBrand.ts            default venture id; no change to RFE voice
server.ts                           skills endpoints, optional search/fetch
gas/Code.gs                         Ventures, ResearchWorkspaces, StrategyDocs, AgentRuns
package.json                        scripts: import:research, sync:skills, test
index.html                          description update
```

---

## 12. Delivery plan

### Phase 0 — Spike (0.5–1 day)

- Copy 3 skills, 1 competitor JSON, and the Ridgeline profile into the repo.
- Build a throwaway `/spike` route that ranks the competitors and renders the top 5.
- Confirm the scoring parity (Graco 85.9) in the browser.
- Confirm `tsx server.ts` + `vite` runs with the new data.

**Exit:** parity proven, no surprises in the toolchain.

### Phase 1 — Research workspace (3–4 days)

- Schemas + import script + seeded dataset.
- `analysisEngine` + parity tests.
- Research mode: overview, table, drawer, gaps, positioning, findings.
- JSON/Markdown export.
- RFE self record (metrics from Brand Brain; unknowns flagged).

**Exit:** a user can answer "who is winning and where are the gaps?" without AI and without leaving the app. All parity fixtures pass.

### Phase 2 — Strategy workspace (4–5 days)

- `VentureProfile` schema + RFE and Ridgeline seeds.
- `businessModel` + parity tests.
- Venture form + live model preview.
- Plan templates + `planRenderer` + number guard.
- Marketing plan and business plan viewer/editor, MD/HTML/print export.
- Brand Brain import from `.agents/product-marketing.md`.

**Exit:** generate both plans for Ridgeline that match the Python output; switch to RFE and see a clear "financial inputs needed" state, not invented numbers.

### Phase 3 — Skills and agents (4–6 days)

- Vendor all 53 skills, index, endpoints, library UI.
- Skill selection + trimming.
- `agentRunner` + tool registry + read tools.
- Research Agent: summarize, find gaps, draft findings, propose updates.
- Strategist: generate sections with selected skills, validate numbers, cite sources.
- Diff-and-confirm writes + undo snapshot.
- Agent run panel with steps, tool calls, token/cost estimate.

**Exit:** a Strategist run produces a marketing plan section using `marketing-plan` + `pricing`, every number traces to the model, and an invalid tool call is rejected without crashing.

### Phase 4 — Content loop and persistence (3–4 days)

- `CampaignBrief` + Composer chip + prompt block.
- "Create campaign" from plan sections and findings.
- "Use as positioning / proof / objection" actions into Brand Brain.
- GAS sheets/actions + v2 export bundle + migration.
- Optional live search provider.

**Exit:** plan → campaign → reel works end to end; refresh and GAS sync preserve research, ventures, and plans; v1 bundles still import.

### Phase 5 — Hardening (3–4 days)

- Cost caps, timeouts, retries, cancellation.
- Accessibility pass, mobile pass, empty/error states.
- Staleness badges (180 days), source health.
- Role/permission model if multi-user is confirmed.
- Docs: user guide, data provenance, skill attribution.

**Exit:** build + typecheck + tests green; a new user can load the dataset, read the market, generate a plan, and create a campaign without a call with the developer.

**Total:** 18–24 working days for one developer; the MVP (Phases 0–2) is 8–10 days.

---

## 13. Test plan

| Layer | Test | Fixture |
|---|---|---|
| Scoring | Rankings, scores, gaps match Python | `analysis_expected.json` |
| Business model | P&L, CAC, LTV, break-even, cash, sensitivity match Python | `model_expected.json` |
| Import | 25 records validate; no metric outside 0–10; asOf set | raw Python JSON |
| Plan renderer | Section count, tables, no unresolved placeholders | snapshot |
| Number guard | Rejects an invented `$1.2M`; accepts `$1,111,200` | unit |
| Skills | 53 indexed; unknown ID 404; truncation under budget | index |
| Agent | Tool sequence, invalid tool retry, max steps, write confirmation, undo | fake transport |
| Storage | v1 bundle imports; v2 round-trips; localStorage quota fallback | unit |
| UI | Empty states, table sort, drawer edit, mobile | manual + Playwright later |
| Build | `npm run lint`, `npm run build`, `node --test` | CI |

Add `"test": "tsx --test src/**/*.test.ts"` to `package.json`. The existing `node:test` suite should keep passing.

**Golden numbers to assert:** 85.9 Graco; 13.0 total opportunity; 3.0 warranty gap; $1,111,200 / −$679,040 / $12,500 year one; $5,555,600 / $152,800 year three; 54 rigs break-even; $2,250,000 raise; $489,000 ending cash.

---

## 14. Risks and mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| **RFE vs Ridgeline confusion** | High | High | Two labeled ventures; RFE default; demo banner; never merge financials |
| LLM invents a number | Medium | High | Deterministic model + number guard + critic; no arithmetic in prompts |
| Context bloat from 53 skills | High | Medium | Server index + top-k + per-skill token cap |
| Agent loops / runaway cost | Medium | Medium | Max 8 steps, 120k tokens, 90 s, cost preview, cancel |
| localStorage quota | Medium | Medium | ~50 KB dataset; cap plans; move to IndexedDB/GAS when >3 MB |
| Data staleness | High | Medium | `asOf` on every record; 180-day dimming; re-run import |
| Competitor claims / defamation | Medium | High | Sources required; dated; fair comparison rules; no unverified claims |
| Prompt injection from web pages | Medium | High | Untrusted wrapper; no instructions from content; allowlist fetch |
| Skill license | Low | Medium | MIT notice + attribution file; keep upstream commit |
| Scope creep into a full CRM | High | Medium | MVP is research + plan; no CRM, no publishing, no analytics in v1 |
| GAS schema drift | Medium | Medium | Additive sheets; `ping` returns `schemaVersion`; localStorage source of truth |
| RFE financial data absent | High | High | Explicit "inputs needed" state; marketing plan can run on assumptions, business plan cannot |

---

## 15. Open questions

1. **Which venture is primary?** RFE's growth plan, or the Ridgeline case study, or both? The plan assumes RFE is default.
2. **RFE financials.** Can we get revenue, gross margin, unit volume, marketing budget, and CAC? Without them, the business plan is a template, not a plan.
3. **RFE product scope.** Proportioners only, or full rigs? This changes the competitor set and the ICP.
4. **Multi-user?** Does the RFE team share one workspace, or does each user need their own? This decides whether Phase 5 adds auth/DB.
5. **Live research?** Do we need web search in v1, or are the captured findings enough for the first release?
6. **Approval workflow.** Who signs off on competitor claims and plan numbers before export?
7. **Content scope.** Keep Create focused on Reels/ads/captions, or add email/landing pages from the plan?
8. **Deployment target.** AI Studio/Cloud Run (Node only) or a VM where a Python sidecar would be possible? The plan assumes Node only.

---

## Appendix A — Parity checklist

| Check | Expected |
|---|---|
| Competitor count | 25 |
| Equipment records | 21 (9 manufacturers, 12 distributors; role map below) |
| Top score | Graco 85.9 |
| #2–#8 | NCFI 73.0, IDI 72.8, Huntsman 71.9, ProPAK 70.9, PMC 66.4, Carlisle 66.3, SprayEZ 65.1 |
| Total opportunity | 13.0 |
| Warranty gap | 3.0 (leader TBD by data) |
| Satisfaction gap | 2.0 |
| Ridgeline year 1 | 12 rigs, $1,111,200 revenue, −$679,040 EBITDA, $12,500 CAC |
| Ridgeline year 2 | 32 rigs, $3,013,600, −$424,760, $6,562 |
| Ridgeline year 3 | 58 rigs, $5,555,600, $152,800, $4,310 |
| Break-even | ~54 rigs/year |
| Raise | $2,250,000 |
| Ending cash | $489,000 |
| Contribution / LTV | $28,525 / $34,195 |
| LTV/CAC | 2.7x year one |

## Appendix B — Seed data inventory

| Source | Destination | Transform |
|---|---|---|
| `data/competitors.json` | `src/data/research/spray-foam-2026/competitors.json` | camelCase, add `role`, `asOf`, `isSelf: false` |
| `data/research_cache/**/finding_*.json` | `findings.json` | snake_case → camelCase; add `id` |
| `data/exports/full_supply_and_demand_report_20261201.md` | `market-report.md` | keep as knowledge doc + report seed |
| `config/venture_profile.json` | `src/data/ventures/ridgeline.json` | camelCase; `isDemo: true` |
| `.agents/product-marketing.md` | `src/data/brand/rfe-context.md` | reference for Brand Brain import |
| `.agents/skills/**` | `skills/**` | copy; add LICENSE + ATTRIBUTION |

**Role map (initial):**

The dataset has 25 records: 21 equipment sellers (17 direct, 4 adjacent) and 4 material suppliers. RFE is added separately with `isSelf: true`.

| Role | Records |
|---|---|
| Direct (17) | Graco, PMC, Carlisle/Binks, Gusmer (Graco), Spray Foam Systems, Spray Foam Systems (ProPAK), SprayEZ, SprayWorks, IDI, Paratus, Akurate, Energy Fox, Spray Foam Solutions USA, Patriot, Associated Equipment & Supply, Spray-Quip, Profoam |
| Adjacent (4) | Intech Equipment, Foam Equipment & Consulting Group, Touch 'n Seal / Convenience Products, Power Adhesives |
| Supplier / partner (4) | NCFI, Huntsman (Demilec + Icynene-Lapolla), Energy Seal Technologies, Foam Supply Inc. |

Role is a judgment call, not a fact in the source data. Review before committing; the source categories are coarse, and several distributors also build rigs.

## Appendix C — Skill groups

| Group | Skills |
|---|---|
| Foundation | product-marketing, marketing-plan, pricing, offers |
| Competition / research | competitor-profiling, competitors, customer-research, reverse-engineer-marketing |
| Acquisition | ads, ad-creative, content-strategy, copywriting, seo-audit, ai-seo, social, events, cold-email, prospecting, public-relations, directory-submissions, link-building, programmatic-seo |
| Conversion | cro, copy-editing, signup, popups, lead-magnets, free-tools, ab-testing |
| Retention / revenue | onboarding, emails, churn-prevention, paywalls, referrals, community-marketing, influencer-marketing, co-marketing |
| Ops / strategy | analytics, attribution, conversion-tracking, revops, sales-enablement, launch, marketing-ideas, marketing-psychology, marketing-council, marketing-loops, site-architecture, schema, image, video, sms, aso |

**Default attachments by plan section:**

| Section | Skills |
|---|---|
| Executive summary | marketing-plan |
| Positioning / ICP | product-marketing |
| Competitive landscape | competitor-profiling, competitors |
| Offer / pricing | pricing, offers |
| Acquisition | marketing-plan, ads, content-strategy |
| Activation | cro, copywriting, offers |
| Retention | emails, churn-prevention |
| Referral | referrals |
| Revenue | pricing, sales-enablement |
| Risks / measurement | analytics, ab-testing |

---

## Appendix D — What not to build (yet)

- A CRM, pipeline tracker, or email sender.
- A publishing/scheduling integration for Instagram or LinkedIn.
- A full multi-tenant auth system.
- A vector database; TF-IDF over 25 competitors and 53 skills is enough.
- A Python sidecar in production.
- Live Reddit scraping; use a search API or manual imports.
- A drag-and-drop report designer.
- Autonomous agents that write without confirmation.

The point of v1 is to prove the loop: **research → decision → content**, with numbers people can trust.
