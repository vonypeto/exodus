// Docs check: relative links resolve, every feature folder follows the template, every acceptance
// criterion has a row in its plan's "Acceptance criteria → tests" table, listed test paths exist, and a
// feature is only `done` when every criterion has a test. Usage: `pnpm docs:check [repo-root]`.
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '../..'));
const problems = [];
const report = (file, message) => problems.push(`${relative(root, file)}: ${message}`);
const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const withoutFences = (text) => text.replace(/^(```|~~~)[\s\S]*?^\1/gm, '');
const isDir = (path) => lstatSync(path).isDirectory();

function markdownFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) return [];
    if (stat.isDirectory()) return name === 'node_modules' ? [] : markdownFiles(path);
    return name.endsWith('.md') ? [path] : [];
  });
}

/** The lines under `heading` up to the next heading of the same or higher level. */
function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.indexOf(heading);
  if (start < 0) return '';
  const level = heading.match(/^#+/)[0].length;
  const end = lines.findIndex((line, i) => i > start && /^#+ /.test(line) && line.match(/^#+/)[0].length <= level);
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n');
}

// 1. Relative links point at files that exist. Third-party skills (skills-lock.json) are copied as
//    published, so only our own skills are checked.
const lockPath = join(root, 'skills-lock.json');
const thirdPartySkills = new Set(existsSync(lockPath) ? Object.keys(JSON.parse(read(lockPath)).skills ?? {}) : []);
const skillsDir = join(root, '.claude/skills');
const files = [
  ...['AGENTS.md', 'CLAUDE.md', 'README.md'].map((f) => join(root, f)).filter(existsSync),
  ...markdownFiles(join(root, 'docs')),
  ...markdownFiles(join(root, '.claude/agents')),
  ...markdownFiles(skillsDir).filter((f) => !thirdPartySkills.has(relative(skillsDir, f).split(/[\\/]/)[0])),
];
for (const file of files) {
  const text = withoutFences(read(file)).replace(/`[^`\n]*`/g, '');
  for (const [, raw] of text.matchAll(/\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g)) {
    if (/^(https?:|mailto:|#)/.test(raw)) continue;
    let target = raw.split('#')[0];
    try { target = decodeURIComponent(target); } catch { report(file, `malformed link ${raw}`); continue; }
    if (!existsSync(resolve(dirname(file), target))) report(file, `broken link ${raw}`);
  }
}

// 2. Feature folders.
const STATUSES = ['planned', 'in progress', 'done', 'parked'];
const SECTIONS = {
  'spec.md': ['## Problem', '## Users and stories', '## Acceptance criteria', '## Requirements', '## Success criteria', '## Out of scope', '## Open questions'],
  'plan.md': ['## Approach', '## Where it lives', '## Data and events', '## Design', '## Failure modes', '## Acceptance criteria → tests', '## Tasks', '## Risks and follow-ups'],
  'design.md': ['## Architecture', '## Flows', '## Contracts', '## UI', '## Data model'],
};
const featuresDir = join(root, 'docs/planning/features');
const roadmapPath = join(root, 'docs/planning/roadmap.md');
const roadmap = existsSync(roadmapPath) ? read(roadmapPath) : '';

for (const feature of existsSync(featuresDir) ? readdirSync(featuresDir) : []) {
  const dir = join(featuresDir, feature);
  if (!isDir(dir)) continue;
  const text = {};
  for (const [name, headings] of Object.entries(SECTIONS)) {
    const path = join(dir, name);
    if (!existsSync(path)) { report(dir, `missing ${name}`); continue; }
    text[name] = withoutFences(read(path));
    const lines = text[name].split('\n');
    for (const heading of headings) if (!lines.includes(heading)) report(path, `missing section "${heading}"`);
  }
  if (!text['spec.md'] || !text['plan.md']) continue;
  const specPath = join(dir, 'spec.md');
  const planPath = join(dir, 'plan.md');

  const status = text['spec.md'].match(/^- \*\*Status:\*\* (.+)$/m)?.[1]?.trim();
  if (!STATUSES.includes(status)) report(specPath, `status must be one of ${STATUSES.join(', ')}`);

  const row = roadmap.split('\n').find((line) => /^\|[^|]*\|[^|]*\]\(features\//.test(line) && line.split('|')[2].includes(`features/${feature}/`));
  if (!row) report(roadmapPath, `feature ${feature} is not listed`);
  else if (status && !row.trim().endsWith(`| ${status} |`)) report(roadmapPath, `${feature} status differs from its spec (${status})`);

  if (status === 'done' && text['spec.md'].includes('[NEEDS CLARIFICATION')) report(specPath, 'done but has an open [NEEDS CLARIFICATION]');

  const criteria = [...text['spec.md'].matchAll(/^### (AC\d+)\b/gm)].map((m) => m[1]);
  if (criteria.length === 0) report(specPath, 'no acceptance criteria (### AC1 — …)');
  for (const ac of new Set(criteria)) if (criteria.filter((c) => c === ac).length > 1) report(specPath, `${ac} appears twice`);
  const rows = new Map();
  for (const line of section(text['plan.md'], '## Acceptance criteria → tests').split('\n')) {
    const ac = line.match(/^\|\s*(AC\d+)\b/)?.[1];
    if (!ac) continue;
    if (rows.has(ac)) report(planPath, `${ac} has more than one row`);
    rows.set(ac, line);
  }
  for (const ac of criteria) {
    const line = rows.get(ac);
    if (!line) { report(planPath, `${ac} has no row in "Acceptance criteria → tests"`); continue; }
    const paths = [...line.matchAll(/`((?:apps|packages|tools)\/[^`*\s]+)`/g)].map((m) => m[1].split(/[#:]/)[0]);
    for (const path of paths) if (!existsSync(join(root, path))) report(planPath, `${ac}: test path ${path} does not exist`);
    const isTest = (path) => /\.(spec|test)\.tsx?$|\.sh$/.test(path) && existsSync(join(root, path))
      && !/\b(describe|test|it)\.skip\(/.test(readFileSync(join(root, path), 'utf8'));
    const gap = /\b(partial\w*|partly|not (covered|tested)|manual|skip\w*|todo)\b/i.test(line);
    if (status === 'done' && (gap || !paths.some(isTest))) {
      report(planPath, `${ac} is not fully tested, so the feature cannot be done`);
    }
  }
  for (const ac of rows.keys()) if (!criteria.includes(ac)) report(planPath, `${ac} has a row but is not in the spec`);
}

if (problems.length) {
  console.error(`docs check: ${problems.length} problem(s)\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log(`docs check: ${files.length} files, links and feature folders OK`);
