import { z } from 'zod';

const YearTriple = z.tuple([z.number(), z.number(), z.number()]);

export const TargetSegmentSchema = z.object({
  name: z.string(),
  description: z.string(),
  priority: z.string(),
  why: z.string(),
});
export type TargetSegment = z.infer<typeof TargetSegmentSchema>;

export const PackageSchema = z.object({
  name: z.string(),
  price: z.number(),
  mix: z.number(),
  platform: z.string(),
  includes: z.string(),
  target: z.string(),
});
export type VenturePackage = z.infer<typeof PackageSchema>;

export const AttachServiceSchema = z.object({
  name: z.string(),
  price: z.number(),
  note: z.string(),
});

export const ChannelMixSchema = z.object({
  channel: z.string(),
  share: z.number(),
  note: z.string(),
});

export const AssumptionSchema = z.object({
  name: z.string(),
  value: z.string(),
  basis: z.string(),
  confidence: z.string(),
});
export type Assumption = z.infer<typeof AssumptionSchema>;

export const VoiceQuoteSchema = z.object({
  quote: z.string(),
  source: z.string(),
});

/**
 * Narrative is the venture's content pack: positioning prose, objections,
 * channel mechanics, risks and milestones. Numbers never live here — the
 * deterministic model supplies those. Optional so a minimal venture still
 * renders a complete (if plainer) plan.
 */
export const VentureNarrativeSchema = z.record(z.string(), z.unknown()).default({});

export const VentureProfileSchema = z.object({
  id: z.string(),
  brandId: z.string().default('primary'),
  companyName: z.string().min(1),
  legalName: z.string().default(''),
  isDemo: z.boolean().default(false),
  workingName: z.boolean().default(false),
  businessModel: z.enum(['rig_builder', 'equipment_manufacturer', 'distributor', 'service']),
  stage: z.string().default('pre-launch'),
  location: z.string().default(''),
  founded: z.string().default(''),
  category: z.string().default(''),
  oneLiner: z.string(),
  positioning: z.string(),
  serviceRegion: z.string(),
  unitLabel: z.string().default('rig'),
  unitLabelPlural: z.string().default('rigs'),
  targetSegments: z.array(TargetSegmentSchema).default([]),
  differentiators: z.array(z.string()).default([]),
  warranty: z.string().default(''),
  packages: z.array(PackageSchema).default([]),
  priceBand: z.object({
    entry: z.number(),
    mid: z.number(),
    high: z.number(),
    currency: z.string().default('USD'),
    note: z.string().default(''),
  }),
  attachServices: z.array(AttachServiceSchema).default([]),
  team: z
    .array(z.object({ role: z.string(), owns: z.string(), status: z.string() }))
    .default([]),
  budget: z.object({
    year1Marketing: z.number(),
    channelMix: z.array(ChannelMixSchema).default([]),
  }),
  goals: z.object({
    year1Units: z.number(),
    year3Units: z.number(),
    northStar: z.string(),
    conversionAction: z.string(),
    pipelineTarget: z.number(),
    targetCac: z.number(),
    targetNps: z.number().default(50),
  }),
  voiceOfCustomer: z
    .object({
      quotes: z.array(VoiceQuoteSchema).default([]),
      painPhrases: z.array(z.string()).default([]),
      avoidPhrases: z.array(z.string()).default([]),
    })
    .prefault({}),
  market: z.object({
    usContractors: z.number(),
    annualPurchaseRate: z.number(),
    replacementUnits: z.number(),
    samShare: z.number(),
    attachMultiplier: z.number().default(1.25),
    assumptionNote: z.string().default(''),
  }),
  financials: z.object({
    unitVolume: YearTriple,
    asp: z.number(),
    grossMargin: z.number(),
    attachRevenuePerUnit: z.number(),
    attachMargin: z.number(),
    recurringRevenuePerUnit: z.number(),
    recurringMargin: z.number(),
    fixedOpex: YearTriple,
    marketingSpend: YearTriple,
    headcount: YearTriple,
    workingCapital: z.number(),
    capex: z.number(),
    fundingRaise: z.number(),
    warrantyReservePct: z.number(),
    useOfFunds: z
      .array(z.object({ name: z.string(), amount: z.number(), note: z.string() }))
      .default([]),
  }),
  assumptions: z.array(AssumptionSchema).default([]),
  narrative: VentureNarrativeSchema,
  updatedAt: z.string().default(''),
});
export type VentureProfile = z.infer<typeof VentureProfileSchema>;

export const PlanSectionSchema = z.object({
  id: z.string(),
  title: z.string(),
  markdown: z.string(),
  generatedBy: z.enum(['template', 'llm', 'edited']).default('template'),
  skillIds: z.array(z.string()).default([]),
  sourceRefs: z.array(z.string()).default([]),
  updatedAt: z.string().default(''),
});
export type PlanSection = z.infer<typeof PlanSectionSchema>;

export const PlanDocSchema = z.object({
  id: z.string(),
  ventureId: z.string(),
  kind: z.enum(['context', 'marketing', 'business']),
  title: z.string(),
  asOf: z.string(),
  model: z.string().default('deterministic'),
  sections: z.array(PlanSectionSchema),
  modelSnapshot: z.record(z.string(), z.unknown()).default({}),
  assumptions: z.array(AssumptionSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type PlanDoc = z.infer<typeof PlanDocSchema>;

export const BUSINESS_MODEL_LABELS: Record<VentureProfile['businessModel'], string> = {
  rig_builder: 'Turnkey rig builder',
  equipment_manufacturer: 'Equipment manufacturer / direct sales',
  distributor: 'Equipment distributor',
  service: 'Service & repair',
};
