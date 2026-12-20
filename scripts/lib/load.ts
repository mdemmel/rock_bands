/** Reads every table in a data directory. */
import { join } from 'node:path';
import { SCHEMA, TABLE_NAMES } from '../../src/data/schema.ts';
import { readCsv } from './csv.ts';
import type { RawTables } from './validate.ts';

export function loadRawTables(dataDir: string): RawTables {
  const raw: RawTables = {};
  for (const table of TABLE_NAMES) raw[table] = readCsv(join(dataDir, SCHEMA[table].file));
  return raw;
}
