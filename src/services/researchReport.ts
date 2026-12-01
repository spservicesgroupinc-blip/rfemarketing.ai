import { gapAnalysis, rankCompetitors } from './analysisEngine';
import { CATEGORY_LABELS, METRIC_LABELS, type ResearchWorkspace } from '../schemas/research';

const money = (value: number): string => `$${Math.round(value).toLocaleString('en-US')}`;

function table(headers: string[], rows: (string | number)[][]): string {
  return [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ].join('\n');
}

/** Deterministic market report. Numbers come from the analysis engine only. */
export function buildMarketReportMarkdown(workspace: ResearchWorkspace): string {
  const market = workspace.competitors.filter((c) => !c.isSelf);
  const self = workspace.competitors.find((c) => c.isSelf);
  const ranked = rankCompetitors(market);
  const gaps = gapAnalysis(market);
  const biggestGaps = Object.entries(gaps.gaps)
    .sort((a, b) => b[1].gap - a[1].gap)
    .slice(0, 6);

  const lines: string[] = [
    `# ${workspace.name}`,
    '',
    `**Industry:** ${workspace.industry}  `,
    `**As of:** ${workspace.asOf}  `,
    `**Coverage:** ${market.length} market competitors, ${workspace.findings.length} captured findings${
      self ? ', plus RFE as the self benchmark' : ''
    }`,
    '',
    '---',
    '',
    '## 1. Competitive scorecard',
    '',
    'Weighted across 14 metrics. Scores are relative research judgements, not audited financials.',
    '',
    table(
      ['Rank', 'Competitor', 'Category', 'Score / 100', 'Weakest metric'],
      ranked.map((row) => [
        row.rank,
        row.competitorName,
        CATEGORY_LABELS[row.category],
        row.score0to100.toFixed(1),
        METRIC_LABELS[row.weakestMetric],
      ])
    ),
    '',
    '## 2. Unmet needs (gap analysis)',
    '',
    `**Total opportunity score:** ${gaps.totalOpportunity.toFixed(1)}`,
    '',
    table(
      ['Metric', 'Gap', 'Best in market', 'Best score'],
      biggestGaps.map(([metric, gap]) => [
        METRIC_LABELS[metric as keyof typeof METRIC_LABELS],
        gap.gap.toFixed(1),
        gap.bestCompetitor ?? '—',
        gap.bestCompetitorValue.toFixed(0),
      ])
    ),
    '',
  ];

  if (self) {
    const selfScore = rankCompetitors([...market, self]).find((row) => row.isSelf);
    if (selfScore) {
      lines.push(
        '## 3. RFE against the market',
        '',
        `RFE scores **${selfScore.score0to100.toFixed(1)}/100**, rank ${selfScore.rank} of ${
          market.length + 1
        } including itself. Weakest area: ${METRIC_LABELS[selfScore.weakestMetric]}.`,
        '',
        'RFE metrics marked unverified (warranty terms, geographic coverage, customer satisfaction) are placeholders, not claims. They are excluded from the market gap analysis above.',
        ''
      );
    }
  }

  if (workspace.priceAnchors.length > 0) {
    lines.push(
      '## 4. Price anchors',
      '',
      table(
        ['Comparison', 'Low', 'High', 'Note'],
        workspace.priceAnchors.map((a) => [a.label, money(a.low), money(a.high), a.note])
      ),
      ''
    );
  }

  lines.push('## 5. Findings and demand signals', '');
  for (const finding of workspace.findings) {
    lines.push(
      `### ${finding.competitor} — ${finding.type.replace(/_/g, ' ')}`,
      '',
      finding.content,
      '',
      finding.sourceUrl ? `Source: [${finding.sourceTitle || finding.sourceUrl}](${finding.sourceUrl})` : 'Source: not recorded',
      ''
    );
  }

  lines.push(
    '---',
    '',
    'Generated deterministically inside BrandPilot from the seeded research workspace.',
    'Metrics are 0-10 research scores; missing metrics count as neutral 5 for ranking and 0 for gap analysis.',
    ''
  );

  return lines.join('\n');
}
