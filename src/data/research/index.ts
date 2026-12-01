import { ResearchWorkspaceSchema, type ResearchWorkspace } from '../../schemas/research';
import rawWorkspace from './spray-foam-2026.json';

/**
 * The seeded spray foam dataset (25 market competitors + RFE self + 10 findings).
 * Regenerate with `node scripts/import-research.mjs`; do not hand-edit the JSON.
 */
export const SPRAY_FOAM_WORKSPACE: ResearchWorkspace =
  ResearchWorkspaceSchema.parse(rawWorkspace);

/** Market competitors only — RFE's own record is excluded for parity with the Python analysis. */
export const MARKET_COMPETITORS = SPRAY_FOAM_WORKSPACE.competitors.filter((c) => !c.isSelf);

export const RFE_SELF_COMPETITOR = SPRAY_FOAM_WORKSPACE.competitors.find((c) => c.isSelf);
