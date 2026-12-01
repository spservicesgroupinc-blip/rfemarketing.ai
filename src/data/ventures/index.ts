import { VentureProfileSchema, type VentureProfile } from '../../schemas/strategy';
import rfeRaw from './rfe.json';
import ridgelineRaw from './ridgeline.json';

/**
 * RFE is the real venture and the default. Ridgeline is a demo/parity fixture
 * from the original research agent and is never presented as RFE's plan.
 */
export const RFE_VENTURE: VentureProfile = VentureProfileSchema.parse(rfeRaw);
export const RIDGELINE_VENTURE: VentureProfile = VentureProfileSchema.parse(ridgelineRaw);

export const DEFAULT_VENTURES: VentureProfile[] = [RFE_VENTURE, RIDGELINE_VENTURE];
export const DEFAULT_VENTURE_ID = RFE_VENTURE.id;
