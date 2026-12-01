# Marketing agent — implementation status

**Date:** 2026-12-01
**Status:** MVP implemented and verified in the running app. Companion to
`MARKETING_RESEARCH_AGENT_INTEGRATION_PLAN.md` (the design); this file records
what actually shipped and what is still pending.

## What is built

| Area | Where | Notes |
|---|---|---|
| Research dataset | `src/data/research/spray-foam-2026.json` | 25 market competitors + RFE self record, 10 findings, themes, price anchors. Regenerate with `node scripts/import-research.mjs`. |
| Venture profiles | `src/data/ventures/rfe.json`, `ridgeline.json` | **RFE is the real, default venture** built from the live RFE site. Ridgeline is a labelled demo/parity fixture. |
| Competitive engine | `src/services/analysisEngine.ts` | Exact port of `analyzer.py`: 14 normalized weights, missing = 5, ranking, positioning, gap analysis. |
| Financial engine | `src/services/businessModel.ts` | Three-year P&L, contribution, LTV, CAC, break-even, TAM/SAM/SOM, cash, use of funds, sensitivity. |
| Plan renderer | `src/services/planRenderer.ts` | 13-section marketing plan, 12-section business plan, Markdown + printable HTML. Numbers only from the model; prose from the venture `narrative` content pack. |
| Research workspace | `src/components/research/` | Overview, competitor table + editable metrics drawer, findings feed with add-form, market report export, JSON import/export/reset. |
| Strategy workspace | `src/components/strategy/` | Venture form + raw JSON editor, live model view with CSV export, plan viewer with per-section Markdown editing, MD/HTML/print export. |
| Skill library | `public/skills/`, `src/services/skillSelector.ts`, `SkillsView` | All 53 MIT skills vendored statically, metadata index in the bundle, task-rule + lexical selection (max 4), attach-to-run, per-section skill labels. |
| Shell | `src/App.tsx`, `src/components/Sidebar.tsx` | Create / Research / Strategy modes persisted in localStorage; Create is unchanged. |
| Persistence | `researchStore.ts`, `strategyStore.ts` | localStorage: `brandpilot:research:v1`, `ventures:v1`, `plans:v1`, `mode:v1`, `activeVenture:v1`, `skills:attached:v1`. |

Commits: `9f84e7d` (seed data), `48e0a05` (engines), `c608712` (workspaces),
`f50578a` (skills).

## Verification

- `npm test` — **23 tests pass**, including exact Python parity: Graco 85.9,
  opportunity 13.0, warranty gap 3.0; Ridgeline revenue $1,111,200 /
  $3,013,600 / $5,555,600, break-even ~54 rigs, ending cash $489,000.
- `npm run lint` (`tsc --noEmit`) — clean.
- `npm run build` — clean.
- Browser-verified on the dev server: research overview shows the expected
  scores and gaps; RFE scores 54.6, rank 13 of 26; strategy model and generated
  business plan show identical figures; skill documents load from
  `/skills/<id>/SKILL.md`.

## RFE planning case (assumptions, editable in the app)

| Year | Systems | Revenue | EBITDA | CAC |
|---|---|---|---|---|
| 2027 | 36 | $766,800 | −$223,152 | $2,500 |
| 2028 | 90 | $1,960,200 | $8,720 | $1,444 |
| 2029 | 150 | $3,346,200 | $340,800 | $1,133 |

Break-even ≈113 systems/year; raise $1.1M; ending cash $726,368; blended ASP
$18,300; LTV/CAC 4.0x in year one.

**Published facts used:** RH500 $18,999, air machine $7,500, air-purge gun $895,
100 ft heated hose $1,950, all five Graco/Carlisle comparison pages, service
turnarounds, wet-testing and same-day parts.

**Still assumptions (never presented as fact):** transfer pump price ($1,650),
complete rig package price ($54,900), 36% equipment gross margin, volumes,
recurring service revenue, warranty terms (unpublished), location and service
geography.

## Not built yet (next slices, in priority order)

**See `FINISHING_PLAN.md` for the full resume guide, acceptance criteria and
RFE business inputs to collect.** Summary:

1. **Brand Brain sync** — push venture positioning, objections and customer
   language into `BrandBrainSchema` (optional fields) so Create uses strategy.
2. **Strategy → campaign brief** — "Create campaign from this section" in
   `PlanView`, prefilling the composer with the initiative and its sources.
3. **LLM narrative pass** — optional AI rewrite of a section with the plan's
   number guard (any `$`, `%`, `x` value must exist in the model allowlist).
4. **GAS sync + export bundle v2** — `Ventures`, `ResearchWorkspaces`,
   `StrategyDocs` sheets; v1 bundles still import.
5. **Live web research** — fixture-first today; add a server search endpoint
   with cost and injection controls.
6. **Code splitting** — the main chunk is ~627 KB; Research/Strategy should be
   lazy-loaded before production traffic grows.

## Commands

```powershell
npm install
npm run dev                      # http://localhost:3000 (PORT=3100 to override)
npm test                         # 23 tests incl. parity fixtures
npm run lint                     # type-check
npm run build
node scripts/import-research.mjs # refresh research + Ridgeline seed data
node scripts/sync-skills.mjs     # re-vendor the 53 skills
node --import tsx scripts/export-plans.mts <outDir>  # MD + HTML for all ventures
```
