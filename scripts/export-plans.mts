/**
 * Exports the seeded ventures' plans to Markdown + printable HTML.
 *   node --import tsx scripts/export-plans.mts [outputDir]
 * Useful for reviewing documents outside the app and for sharing deliverables.
 */
import fs from 'node:fs';
import path from 'node:path';
import { buildPlanDoc, markdownToHtmlDocument, planDocToMarkdown } from '../src/services/planRenderer';
import { MARKET_COMPETITORS } from '../src/data/research';
import { DEFAULT_VENTURES } from '../src/data/ventures';

const outDir = path.resolve(process.argv[2] ?? 'exports');
fs.mkdirSync(outDir, { recursive: true });

for (const venture of DEFAULT_VENTURES) {
  for (const kind of ['marketing', 'business'] as const) {
    const doc = buildPlanDoc(venture, kind, MARKET_COMPETITORS);
    const markdown = planDocToMarkdown(doc);
    const html = markdownToHtmlDocument(markdown, doc.title, `Prepared ${doc.asOf.slice(0, 10)}`);
    const base = `${venture.id}-${kind}-plan`;
    fs.writeFileSync(path.join(outDir, `${base}.md`), markdown, 'utf8');
    fs.writeFileSync(path.join(outDir, `${base}.html`), html, 'utf8');
    console.log(`${base}: ${doc.sections.length} sections, ${markdown.length} chars`);
  }
}
console.log(`Wrote plans to ${outDir}`);
