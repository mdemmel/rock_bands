/**
 * CSV reading and writing, tolerant of spreadsheet quirks: a UTF-8 BOM (Excel),
 * CRLF line endings, stray spaces around cells, and fully blank rows.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import Papa from 'papaparse';

export type RawRow = Record<string, string>;

export interface RawTable {
  /** Column names in file order. */
  header: string[];
  rows: RawRow[];
}

export function parseCsv(text: string): RawTable {
  const clean = text.replace(/^\uFEFF/, '');
  const result = Papa.parse<string[]>(clean, { skipEmptyLines: 'greedy' });
  const [headerRow = [], ...body] = result.data;
  const header = headerRow.map((h) => h.trim());
  const rows = body.map((cells) => {
    const row: RawRow = {};
    header.forEach((name, i) => {
      row[name] = (cells[i] ?? '').trim();
    });
    return row;
  });
  return { header, rows };
}

export function readCsv(path: string): RawTable | null {
  if (!existsSync(path)) return null;
  return parseCsv(readFileSync(path, 'utf8'));
}

export function formatCsv(header: string[], rows: RawRow[]): string {
  const data = rows.map((row) => header.map((h) => row[h] ?? ''));
  return Papa.unparse({ fields: header, data }, { newline: '\n' }) + '\n';
}

/** Writes the file only if its content changed. Returns true when written. */
export function writeCsv(path: string, header: string[], rows: RawRow[]): boolean {
  const next = formatCsv(header, rows);
  if (existsSync(path) && readFileSync(path, 'utf8') === next) return false;
  writeFileSync(path, next);
  return true;
}
