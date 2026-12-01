import { z } from 'zod';

export const MetricKeySchema = z.enum([
  'company_size',
  'years_in_business',
  'geographic_coverage',
  'product_range',
  'price_positioning',
  'output_rate',
  'max_pressure_rating',
  'temperature_control',
  'portability',
  'warranty_terms',
  'dealer_network_size',
  'training_and_support',
  'digital_presence',
  'customer_satisfaction',
]);
export type MetricKey = z.infer<typeof MetricKeySchema>;

export const METRIC_KEYS = MetricKeySchema.options;

export const METRIC_LABELS: Record<MetricKey, string> = {
  company_size: 'Company size',
  years_in_business: 'Years in business',
  geographic_coverage: 'Geographic coverage',
  product_range: 'Product range',
  price_positioning: 'Price positioning',
  output_rate: 'Output rate',
  max_pressure_rating: 'Max pressure rating',
  temperature_control: 'Temperature control',
  portability: 'Portability',
  warranty_terms: 'Warranty terms',
  dealer_network_size: 'Dealer network',
  training_and_support: 'Training & support',
  digital_presence: 'Digital presence',
  customer_satisfaction: 'Customer satisfaction',
};

export const MetricConfidenceSchema = z.enum(['verified', 'estimated', 'unverified']);
export type MetricConfidence = z.infer<typeof MetricConfidenceSchema>;

export const SwotSchema = z.object({
  strengths: z.array(z.string()).default([]),
  weaknesses: z.array(z.string()).default([]),
  opportunities: z.array(z.string()).default([]),
  threats: z.array(z.string()).default([]),
});
export type Swot = z.infer<typeof SwotSchema>;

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
  metrics: z.partialRecord(MetricKeySchema, z.number().min(0).max(10)).default({}),
  metricConfidence: z.partialRecord(MetricKeySchema, MetricConfidenceSchema).default({}),
  swot: SwotSchema.default({ strengths: [], weaknesses: [], opportunities: [], threats: [] }),
  researchNotes: z.array(z.string()).default([]),
  dataSources: z.array(z.string()).default([]),
  asOf: z.string().default(''),
  updatedAt: z.string().default(''),
});
export type Competitor = z.infer<typeof CompetitorSchema>;

export const FindingSchema = z.object({
  id: z.string(),
  competitor: z.string(),
  type: z.enum([
    'pricing',
    'product',
    'demand_signal',
    'support',
    'warranty',
    'review',
    'supplier',
    'other',
  ]),
  content: z.string().min(1),
  sourceUrl: z.string().default(''),
  sourceTitle: z.string().default(''),
  retrievedAt: z.string().default(''),
});
export type Finding = z.infer<typeof FindingSchema>;

export const MarketThemeSchema = z.object({
  title: z.string(),
  detail: z.string(),
  sourceUrl: z.string().default(''),
});
export type MarketTheme = z.infer<typeof MarketThemeSchema>;

export const PriceAnchorSchema = z.object({
  label: z.string(),
  low: z.number(),
  high: z.number(),
  note: z.string().default(''),
});
export type PriceAnchor = z.infer<typeof PriceAnchorSchema>;

export const ResearchWorkspaceSchema = z.object({
  id: z.string().default('spray-foam-2026'),
  name: z.string(),
  industry: z.string(),
  asOf: z.string(),
  competitors: z.array(CompetitorSchema),
  findings: z.array(FindingSchema),
  themes: z.array(MarketThemeSchema).default([]),
  priceAnchors: z.array(PriceAnchorSchema).default([]),
  updatedAt: z.string(),
});
export type ResearchWorkspace = z.infer<typeof ResearchWorkspaceSchema>;

export const CATEGORY_LABELS: Record<Competitor['category'], string> = {
  equipment_manufacturer: 'Equipment manufacturer',
  equipment_distributor: 'Equipment distributor',
  material_supplier: 'Material supplier',
};

export const FINDING_TYPE_LABELS: Record<Finding['type'], string> = {
  pricing: 'Pricing',
  product: 'Product',
  demand_signal: 'Demand signal',
  support: 'Support',
  warranty: 'Warranty',
  review: 'Review',
  supplier: 'Supplier',
  other: 'Other',
};
