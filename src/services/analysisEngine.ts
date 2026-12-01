import {
  METRIC_KEYS,
  type Competitor,
  type MetricKey,
  type Swot,
} from '../schemas/research';

/**
 * Port of spray_foam_research_agent/modules/analyzer.py.
 * Weights are normalized to sum 1.0; missing metrics score 5 for ranking and
 * 0 for gap analysis, exactly as the Python original does.
 */
export const DEFAULT_METRIC_WEIGHTS: Record<MetricKey, number> = (() => {
  const raw: Record<MetricKey, number> = {
    company_size: 0.08,
    years_in_business: 0.06,
    geographic_coverage: 0.1,
    product_range: 0.1,
    price_positioning: 0.08,
    output_rate: 0.06,
    max_pressure_rating: 0.06,
    temperature_control: 0.06,
    portability: 0.05,
    warranty_terms: 0.06,
    dealer_network_size: 0.08,
    training_and_support: 0.07,
    digital_presence: 0.06,
    customer_satisfaction: 0.08,
  };
  const total = Object.values(raw).reduce((sum, w) => sum + w, 0);
  return Object.fromEntries(
    Object.entries(raw).map(([k, w]) => [k, w / total])
  ) as Record<MetricKey, number>;
})();

const round = (value: number, decimals: number): number => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

const clamp = (value: number): number => Math.max(0, Math.min(10, value));

export interface MetricDetail {
  rawScore: number;
  weight: number;
  weightedScore: number;
  verified: boolean;
}

export interface ScoredCompetitor {
  competitorId: string;
  competitorName: string;
  category: Competitor['category'];
  isSelf: boolean;
  score0to100: number;
  score0to10: number;
  metricDetail: Record<MetricKey, MetricDetail>;
  weakestMetric: MetricKey;
}

export function scoreCompetitor(competitor: Competitor): ScoredCompetitor {
  let total = 0;
  const metricDetail = {} as Record<MetricKey, MetricDetail>;

  for (const metric of METRIC_KEYS) {
    const weight = DEFAULT_METRIC_WEIGHTS[metric];
    const entry = competitor.metrics[metric];
    const raw = clamp(entry ?? 5);
    const weighted = raw * weight;
    total += weighted;
    metricDetail[metric] = {
      rawScore: round(raw, 2),
      weight: round(weight, 3),
      weightedScore: round(weighted, 4),
      verified: competitor.metricConfidence[metric] === 'verified',
    };
  }

  const weakestMetric = METRIC_KEYS.reduce((weakest, metric) =>
    metricDetail[metric].rawScore < metricDetail[weakest].rawScore ? metric : weakest
  );

  return {
    competitorId: competitor.id,
    competitorName: competitor.name,
    category: competitor.category,
    isSelf: competitor.isSelf,
    score0to100: round(total * 10, 2),
    score0to10: round(total, 2),
    metricDetail,
    weakestMetric,
  };
}

export interface RankedCompetitor extends ScoredCompetitor {
  rank: number;
}

export function rankCompetitors(competitors: Competitor[]): RankedCompetitor[] {
  return competitors
    .map(scoreCompetitor)
    .sort((a, b) => b.score0to100 - a.score0to100)
    .map((row, index) => ({ ...row, rank: index + 1 }));
}

export function summarizeSwot(competitor: Competitor): Swot {
  return {
    strengths: [...competitor.swot.strengths],
    weaknesses: [...competitor.swot.weaknesses],
    opportunities: [...competitor.swot.opportunities],
    threats: [...competitor.swot.threats],
  };
}

export interface PositioningPoint {
  id: string;
  name: string;
  category: Competitor['category'];
  x: number;
  y: number;
  xMetric: MetricKey;
  yMetric: MetricKey;
}

export function positioningMatrix(
  competitors: Competitor[],
  xMetric: MetricKey = 'price_positioning',
  yMetric: MetricKey = 'product_range'
): PositioningPoint[] {
  return competitors.map((c) => ({
    id: c.id,
    name: c.name,
    category: c.category,
    x: clamp(c.metrics[xMetric] ?? 5),
    y: clamp(c.metrics[yMetric] ?? 5),
    xMetric,
    yMetric,
  }));
}

export interface MetricGap {
  target: number;
  bestCompetitorValue: number;
  bestCompetitor: string | null;
  gap: number;
}

export interface GapAnalysis {
  gaps: Record<MetricKey, MetricGap>;
  totalOpportunity: number;
  computedFor: string[];
}

export function gapAnalysis(
  competitors: Competitor[],
  targetMetrics?: Partial<Record<MetricKey, number>>
): GapAnalysis {
  const gaps = {} as Record<MetricKey, MetricGap>;

  for (const metric of METRIC_KEYS) {
    let bestValue = 0;
    let bestCompetitor: string | null = null;
    for (const c of competitors) {
      const value = c.metrics[metric] ?? 0;
      if (value > bestValue) {
        bestValue = value;
        bestCompetitor = c.name;
      }
    }
    const target = targetMetrics?.[metric] ?? 10;
    gaps[metric] = {
      target,
      bestCompetitorValue: round(bestValue, 2),
      bestCompetitor,
      gap: round(Math.max(0, target - bestValue), 2),
    };
  }

  return {
    gaps,
    totalOpportunity: round(
      Object.values(gaps).reduce((sum, g) => sum + g.gap, 0),
      2
    ),
    computedFor: competitors.map((c) => c.name),
  };
}

export interface AnalysisResult {
  ranked: RankedCompetitor[];
  gapAnalysis: GapAnalysis;
  positioning: PositioningPoint[];
}

export function analyzeAll(competitors: Competitor[]): AnalysisResult {
  return {
    ranked: rankCompetitors(competitors),
    gapAnalysis: gapAnalysis(competitors),
    positioning: positioningMatrix(competitors),
  };
}
