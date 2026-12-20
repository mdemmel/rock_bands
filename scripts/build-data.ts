/**
 * npm run data — validates data/*.csv and writes src/generated/dataset.json.
 *
 *   --check     validate only, write nothing
 *   --verbose   list every warning instead of a few per kind
 *
 * Exits with status 1 when there are errors, so a broken spreadsheet stops
 * the build instead of shipping.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Dataset } from '../src/data/types.ts';
import { loadRawTables } from './lib/load.ts';
import { formatIssues } from './lib/report.ts';
import { validate, type Issue } from './lib/validate.ts';
import { deriveLinks } from '../src/data/derive/links.ts';
import { aggregateLinks } from '../src/data/derive/aggregate.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const dataDir = join(root, 'data');
const outFile = join(root, 'src/generated/dataset.json');

const result = validate(loadRawTables(dataDir), {
  imageExists: (file) => existsSync(join(root, 'public/images', file)),
});

// Network edges can only be derived from data that passed validation.
const edges = result.errorCount === 0 ? aggregateLinks(deriveLinks(result.tables)) : [];
if (result.errorCount === 0) {
  const connected = new Set(edges.flatMap((e) => [e.source, e.target]));
  result.tables.artists.forEach((a, i) => {
    if (a.profile_status === 'stub' || connected.has(a.artist_id)) return;
    const issue: Issue = { severity: 'warning', code: 'no-connections', file: 'artists.csv', row: i + 2, message: `${a.name} has no connections to other artists` };
    result.issues.push(issue);
    result.warningCount++;
  });
}

const output = formatIssues(result.issues, args.has('--verbose'));
if (output) console.log(output);

const counts = Object.entries(result.tables)
  .map(([name, rows]) => `${rows.length} ${name}`)
  .join(', ');
console.log(`\n${counts}`);
if (edges.length) console.log(`${edges.length} network edges from ${edges.reduce((n, e) => n + e.weight, 0)} pieces of evidence`);

if (result.errorCount > 0) {
  console.error(`\nData check failed with ${result.errorCount} error(s). Nothing was written.`);
  process.exit(1);
}

if (args.has('--check')) {
  console.log(`\nData OK (${result.warningCount} warnings).`);
} else {
  const dataset: Dataset = { tables: result.tables, edges };
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify(dataset));
  console.log(`\nData OK (${result.warningCount} warnings). Wrote src/generated/dataset.json`);
}
