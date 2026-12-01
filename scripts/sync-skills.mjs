/**
 * Vendors the 53 MIT-licensed marketing skills into the app.
 *   node scripts/sync-skills.mjs
 * Copies SKILL.md files to public/skills/<id>/SKILL.md (served statically by
 * Vite/Express) and writes a small metadata index into src/data/skills.
 * The full 850 KB corpus is never bundled into the JS build.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const source = path.resolve(repoRoot, '..', '.agents', 'skills');
const publicDir = path.join(repoRoot, 'public', 'skills');
const outIndex = path.join(repoRoot, 'src', 'data', 'skills', 'index.json');

if (!fs.existsSync(source)) {
  console.error(`Skill source not found: ${source}`);
  process.exit(1);
}

fs.mkdirSync(publicDir, { recursive: true });
fs.mkdirSync(path.dirname(outIndex), { recursive: true });

const readMeta = (meta, key) => {
  const lines = meta.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`${key}:`));
  if (start === -1) return '';
  let value = lines[start].slice(key.length + 1).trim();
  const continuation = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^\s+\S/.test(lines[i])) continuation.push(lines[i].trim());
    else break;
  }
  if (continuation.length) value = [value, ...continuation].join(' ');
  return value
    .replace(/^>/, '')
    .replace(/^["']|["']$/g, '')
    .trim();
};

const index = [];
for (const dir of fs.readdirSync(source)) {
  const skillPath = path.join(source, dir, 'SKILL.md');
  if (!fs.existsSync(skillPath)) continue;
  const markdown = fs.readFileSync(skillPath, 'utf8');
  const parsed = markdown.replace(/\r\n/g, '\n');
  const frontmatter = parsed.match(/^---\n([\s\S]*?)\n---/);
  const meta = frontmatter ? frontmatter[1] : '';
  const name = readMeta(meta, 'name') || dir;
  const description = readMeta(meta, 'description');
  const version = meta.match(/version:\s*([\d.]+)/)?.[1] ?? '';
  const headings = [...parsed.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1].trim()).slice(0, 12);
  const tags = [...new Set(
    `${dir} ${description}`
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 4)
  )].slice(0, 14);

  const targetDir = path.join(publicDir, dir);
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(path.join(targetDir, 'SKILL.md'), markdown, 'utf8');

  index.push({ id: dir, name, description, version, bytes: Buffer.byteLength(markdown), headings, tags });
}

index.sort((a, b) => a.id.localeCompare(b.id));
fs.writeFileSync(outIndex, `${JSON.stringify(index, null, 2)}\n`, 'utf8');
console.log(`Vendored ${index.length} skills → public/skills and src/data/skills/index.json`);
