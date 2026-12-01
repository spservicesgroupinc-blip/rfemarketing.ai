import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPlanDoc,
  markdownToHtmlDocument,
  planDocToMarkdown,
  renderVentureContext,
} from './planRenderer';
import { MARKET_COMPETITORS } from '../data/research';
import { RFE_VENTURE, RIDGELINE_VENTURE } from '../data/ventures';

test('RFE business plan has 12 sections and uses model-computed figures', () => {
  const doc = buildPlanDoc(RFE_VENTURE, 'business', MARKET_COMPETITORS);
  assert.equal(doc.kind, 'business');
  assert.equal(doc.sections.length, 12);
  const markdown = planDocToMarkdown(doc);
  assert.ok(markdown.includes('RFE Foam Equipment'));
  assert.ok(!markdown.includes('Ridgeline Spray Systems'), 'RFE plan must not mention the demo venture');
  assert.ok(markdown.includes('$18,999'), 'published RH500 price should appear');
  const year3 = doc.modelSnapshot.years as { revenue: number; ebitda: number }[];
  const formattedRevenue = `$${Math.round(year3[2].revenue).toLocaleString('en-US')}`;
  assert.ok(markdown.includes(formattedRevenue), 'P&L figure should match the model snapshot');
  assert.ok(markdown.includes('ASSUMPTION') || markdown.includes('assumption'));
});

test('RFE marketing plan has 13 sections and reflects the channel budget', () => {
  const doc = buildPlanDoc(RFE_VENTURE, 'marketing', MARKET_COMPETITORS);
  assert.equal(doc.sections.length, 13);
  const markdown = planDocToMarkdown(doc);
  assert.ok(markdown.includes('$90,000'), 'year-one marketing budget');
  assert.ok(markdown.includes('Comparison'), 'comparison content channel');
  assert.ok(!markdown.includes('Ridgeline'));
});

test('Ridgeline demo plan is labelled and keeps its own numbers', () => {
  const doc = buildPlanDoc(RIDGELINE_VENTURE, 'business', MARKET_COMPETITORS);
  const markdown = planDocToMarkdown(doc);
  assert.ok(RIDGELINE_VENTURE.isDemo);
  assert.ok(markdown.includes('Ridgeline Spray Systems'));
  assert.ok(markdown.includes('$1,111,200'));
  assert.ok(markdown.includes('$5,555,600'));
  assert.ok(!markdown.includes('RH500'), 'demo plan should not inherit RFE products');
});

test('edited sections survive markdown export and regenerate replaces them', () => {
  const doc = buildPlanDoc(RFE_VENTURE, 'marketing', MARKET_COMPETITORS);
  const edited = {
    ...doc,
    sections: doc.sections.map((s, i) =>
      i === 0 ? { ...s, markdown: `${s.markdown}\n\nCustom founder note.`, generatedBy: 'edited' as const } : s
    ),
  };
  assert.ok(planDocToMarkdown(edited).includes('Custom founder note.'));
  const regenerated = buildPlanDoc(RFE_VENTURE, 'marketing', MARKET_COMPETITORS);
  assert.ok(!planDocToMarkdown(regenerated).includes('Custom founder note.'));
});

test('RFE product marketing context uses the venture narrative and research gaps', () => {
  const context = renderVentureContext(RFE_VENTURE, MARKET_COMPETITORS);
  assert.ok(context.includes('# Product Marketing Context'));
  assert.ok(context.includes('RFE Foam Equipment'));
  assert.ok(context.includes('Warranty terms: gap 3.0'));
  assert.ok(context.includes('"At that price it must be junk."'));
  assert.ok(!context.includes('Ridgeline'));
});

test('HTML export renders headings, tables and print styles', () => {
  const doc = buildPlanDoc(RFE_VENTURE, 'business', MARKET_COMPETITORS);
  const html = markdownToHtmlDocument(planDocToMarkdown(doc), doc.title, 'test');
  assert.ok(html.includes('<table>'));
  assert.ok(html.includes('<h2>9. Financial plan</h2>'));
  assert.ok(html.includes('@media print'));
  assert.ok(!html.includes('undefined'));
});
