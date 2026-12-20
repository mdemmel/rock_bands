/**
 * Validates the raw CSV tables against SCHEMA and converts them to typed rows.
 *
 * Pure: takes parsed tables in memory (so tests can use small fixtures) and an
 * optional callback to check that image files exist. Errors fail the build;
 * warnings are reported but allowed.
 */
import {
  SCHEMA,
  SOURCED_TABLES,
  TABLE_NAMES,
  columnNames,
  type ColumnSpec,
  type TableName,
} from '../../src/data/schema.ts';
import { RELATIONSHIP_TYPES, type RelationshipType } from '../../src/data/relationshipTypes.ts';
import type { Tables } from '../../src/data/types.ts';
import type { RawTable } from './csv.ts';

export type Severity = 'error' | 'warning';

export interface Issue {
  severity: Severity;
  /** Stable machine-readable code, used to group warnings and in tests. */
  code: string;
  file: string;
  /** Spreadsheet row number (the header is row 1). */
  row?: number;
  column?: string;
  message: string;
}

export interface ValidateOptions {
  /** Returns whether public/images/<file> exists. Skipped when absent. */
  imageExists?: (file: string) => boolean;
}

export interface ValidationResult {
  issues: Issue[];
  tables: Tables;
  errorCount: number;
  warningCount: number;
}

export type RawTables = Partial<Record<TableName, RawTable | null>>;

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const URL_RE = /^https?:\/\/\S+$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const YEAR_RE = /^\d{4}$/;
const INT_RE = /^-?\d+$/;
const TRUE_WORDS = new Set(['true', 'yes', 'y', '1']);
const FALSE_WORDS = new Set(['false', 'no', 'n', '0']);

type Value = string | number | boolean | null | string[];
type AnyRow = Record<string, Value>;

/** Parses one (non-multi) cell. Returns the value or an error message. */
function parseValue(raw: string, spec: ColumnSpec): { value: Value } | { error: string } {
  switch (spec.type) {
    case 'id':
      return ID_RE.test(raw)
        ? { value: raw }
        : { error: `"${raw}" is not a valid id (use lowercase letters, digits and hyphens, e.g. "eric-clapton")` };
    case 'year': {
      const n = Number(raw);
      return YEAR_RE.test(raw) && n >= 1800 && n <= 2100
        ? { value: n }
        : { error: `"${raw}" is not a four-digit year` };
    }
    case 'int':
      return INT_RE.test(raw) ? { value: Number(raw) } : { error: `"${raw}" is not a whole number` };
    case 'bool': {
      const w = raw.toLowerCase();
      if (TRUE_WORDS.has(w)) return { value: true };
      if (FALSE_WORDS.has(w)) return { value: false };
      return { error: `"${raw}" should be true or false` };
    }
    case 'url':
      return URL_RE.test(raw)
        ? { value: raw }
        : { error: `"${raw}" is not a web address starting with http:// or https://` };
    case 'date': {
      const m = DATE_RE.exec(raw);
      const ok =
        m !== null &&
        !Number.isNaN(Date.parse(raw)) &&
        new Date(raw).toISOString().startsWith(raw);
      return ok ? { value: raw } : { error: `"${raw}" is not a date in YYYY-MM-DD form` };
    }
    case 'color':
      return COLOR_RE.test(raw) ? { value: raw.toUpperCase() } : { error: `"${raw}" is not a #RRGGBB color` };
    case 'enum':
      return spec.values?.includes(raw)
        ? { value: raw }
        : { error: `"${raw}" is not one of: ${spec.values?.join(', ')}` };
    case 'string':
    case 'text':
      return { value: raw };
  }
}

export function validate(raw: RawTables, options: ValidateOptions = {}): ValidationResult {
  const issues: Issue[] = [];
  const tables = {} as Record<TableName, AnyRow[]>;
  // Row number for each converted row, to point issues at the spreadsheet.
  const lineOf = new Map<AnyRow, number>();

  const add = (severity: Severity, code: string, table: TableName, message: string, row?: AnyRow, column?: string) => {
    issues.push({
      severity,
      code,
      file: SCHEMA[table].file,
      row: row ? lineOf.get(row) : undefined,
      column,
      message,
    });
  };

  // 1. Files, headers and cell values.
  for (const table of TABLE_NAMES) {
    const spec = SCHEMA[table];
    const expected = columnNames(table);
    const columns = spec.columns as Record<string, ColumnSpec>;
    const source = raw[table];
    tables[table] = [];
    if (!source) {
      add('error', 'missing-file', table, `data/${spec.file} is missing`);
      continue;
    }
    const missing = expected.filter((c) => !source.header.includes(c));
    for (const c of missing) add('error', 'missing-column', table, `column "${c}" is missing from the header`);
    for (const c of source.header) {
      if (!expected.includes(c)) add('warning', 'unknown-column', table, `column "${c}" is not in the schema and is ignored`);
    }
    if (missing.length) continue;

    source.rows.forEach((cells, index) => {
      const row: AnyRow = {};
      lineOf.set(row, index + 2);
      for (const name of expected) {
        const col = columns[name]!;
        const text = cells[name] ?? '';
        if (col.multi) {
          const parts = text.split(';').map((s) => s.trim()).filter(Boolean);
          const values: string[] = [];
          for (const part of parts) {
            const r = parseValue(part, col);
            if ('error' in r) add('error', 'bad-value', table, r.error, row, name);
            else values.push(String(r.value));
          }
          row[name] = values;
          continue;
        }
        if (text === '') {
          if (col.required) add('error', 'required', table, `"${name}" is required`, row, name);
          row[name] = name === 'certainty' ? 'confirmed' : null;
          continue;
        }
        const r = parseValue(text, col);
        if ('error' in r) {
          add('error', 'bad-value', table, r.error, row, name);
          row[name] = null;
        } else {
          row[name] = r.value;
        }
      }
      tables[table].push(row);
    });
  }

  // 2. Keys and unique columns.
  const keySets = {} as Record<TableName, Set<string>>;
  for (const table of TABLE_NAMES) {
    const spec = SCHEMA[table];
    const keys = new Set<string>();
    for (const row of tables[table]) {
      const parts = spec.key.map((k) => row[k]);
      if (parts.some((p) => p === null)) continue; // already reported as required
      const key = parts.join(' + ');
      if (keys.has(key)) add('error', 'duplicate-key', table, `duplicate ${spec.key.join(' + ')} "${key}"`, row, spec.key[0]);
      keys.add(key);
    }
    keySets[table] = keys;
    for (const [name, col] of Object.entries(spec.columns as Record<string, ColumnSpec>)) {
      if (!col.unique) continue;
      const seen = new Set<Value>();
      for (const row of tables[table]) {
        const v = row[name];
        if (v === null || v === undefined) continue;
        if (seen.has(v)) add('error', 'duplicate-value', table, `"${String(v)}" appears more than once in "${name}"`, row, name);
        seen.add(v);
      }
    }
  }

  // 3. References between tables.
  for (const table of TABLE_NAMES) {
    for (const [name, col] of Object.entries(SCHEMA[table].columns as Record<string, ColumnSpec>)) {
      if (!col.ref) continue;
      const target = col.ref as TableName;
      const targetIds = keySets[target];
      for (const row of tables[table]) {
        const v = row[name];
        const ids = Array.isArray(v) ? v : v === null ? [] : [String(v)];
        for (const id of ids) {
          if (!targetIds.has(id)) {
            add('error', 'unknown-reference', table, `"${id}" does not exist in ${SCHEMA[target].file}`, row, name);
          }
        }
      }
    }
  }

  // 4. Rules that span columns.
  const yearOrder = (table: TableName, start: string, end: string) => {
    for (const row of tables[table]) {
      const a = row[start];
      const b = row[end];
      if (typeof a === 'number' && typeof b === 'number' && b < a) {
        add('error', 'end-before-start', table, `${end} (${b}) is before ${start} (${a})`, row, end);
      }
    }
  };
  yearOrder('artists', 'active_start', 'active_end');
  yearOrder('people', 'birth_year', 'death_year');
  yearOrder('memberships', 'start_year', 'end_year');
  yearOrder('relationships', 'start_year', 'end_year');

  // Every claim needs a source unless it is explicitly marked uncertain.
  for (const table of SOURCED_TABLES) {
    for (const row of tables[table]) {
      const ids = row.source_ids as string[];
      if (ids.length === 0 && row.certainty !== 'uncertain') {
        add('error', 'missing-source', table, 'needs at least one source_id, or certainty "uncertain"', row, 'source_ids');
      }
    }
  }

  // Relationships point at artists or people depending on *_kind.
  const kindTable = { artist: 'artists', person: 'people' } as const;
  for (const row of tables.relationships) {
    const type = row.relationship_type as RelationshipType | null;
    for (const end of ['from', 'to'] as const) {
      const kind = row[`${end}_kind`] as 'artist' | 'person' | null;
      const id = row[`${end}_id`] as string | null;
      if (!kind || !id) continue;
      if (!keySets[kindTable[kind]].has(id)) {
        add('error', 'unknown-reference', 'relationships', `"${id}" does not exist in ${SCHEMA[kindTable[kind]].file}`, row, `${end}_id`);
      }
      if (type) {
        const allowed = RELATIONSHIP_TYPES[type].endpoints as readonly string[];
        if (!allowed.includes(kind)) {
          add('error', 'bad-endpoint', 'relationships', `a "${type}" relationship cannot have a ${kind} at the ${end} end (allowed: ${allowed.join(', ')})`, row, `${end}_kind`);
        }
      }
    }
    if (row.from_kind === row.to_kind && row.from_id === row.to_id && row.from_id !== null) {
      add('error', 'self-reference', 'relationships', 'a relationship cannot connect something to itself', row, 'to_id');
    }
  }

  for (const row of tables.songs) {
    if (row.original_song_id !== null && row.original_song_id === row.song_id) {
      add('error', 'self-reference', 'songs', 'original_song_id cannot be the song itself', row, 'original_song_id');
    }
  }

  for (const row of tables.timeline_events) {
    const m = row.month;
    const d = row.day;
    if (typeof m === 'number' && (m < 1 || m > 12)) add('error', 'bad-value', 'timeline_events', `month ${m} must be 1–12`, row, 'month');
    if (typeof d === 'number' && (d < 1 || d > 31)) add('error', 'bad-value', 'timeline_events', `day ${d} must be 1–31`, row, 'day');
    if (typeof d === 'number' && m === null) add('error', 'bad-value', 'timeline_events', 'a day needs a month', row, 'day');
  }

  for (const row of tables.images) {
    const missing = (['license', 'source_url'] as const).filter((c) => row[c] === null);
    if (missing.length) {
      add('warning', 'image-no-credit', 'images', `${String(row.image_id)} has no ${missing.join(' or ')}`, row, missing[0]);
    }
  }

  if (options.imageExists) {
    for (const row of tables.images) {
      const file = row.file as string | null;
      if (file && !options.imageExists(file)) {
        add('error', 'missing-image-file', 'images', `public/images/${file} does not exist`, row, 'file');
      }
    }
  }

  // Artists: categories, completeness.
  const artistType = new Map(tables.artists.map((a) => [a.artist_id, a.artist_type]));
  for (const row of tables.artists) {
    const stub = row.profile_status === 'stub';
    if (row.category_id === null) {
      if (stub) add('warning', 'stub-no-category', 'artists', `${row.name}: no category yet (shown uncolored)`, row, 'category_id');
      else add('error', 'required', 'artists', '"category_id" is required unless profile_status is stub', row, 'category_id');
    }
    if (stub) {
      add('warning', 'stub-profile', 'artists', `${row.name} is a stub profile`, row, 'profile_status');
      continue;
    }
    if (!row.bio) add('warning', 'no-bio', 'artists', `${row.name} has no bio`, row, 'bio');
    if (!row.image_id) add('warning', 'no-image', 'artists', `${row.name} has no photo`, row, 'image_id');
    if (!row.spotify_url) add('warning', 'no-spotify', 'artists', `${row.name} has no Spotify link`, row, 'spotify_url');
    if ((row.source_ids as string[]).length === 0) add('warning', 'no-sources', 'artists', `${row.name} cites no sources`, row, 'source_ids');
  }

  for (const row of tables.people) {
    const solo = row.solo_artist_id as string | null;
    if (solo && artistType.has(solo) && artistType.get(solo) !== 'solo') {
      add('warning', 'solo-not-solo', 'people', `solo_artist_id "${solo}" is a ${String(artistType.get(solo))}, not a solo artist`, row, 'solo_artist_id');
    }
  }

  for (const row of tables.songs) {
    if (row.year === null) add('warning', 'song-no-year', 'songs', `"${row.title}" has no original release year`, row, 'year');
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  return {
    issues,
    tables: tables as unknown as Tables,
    errorCount,
    warningCount: issues.length - errorCount,
  };
}
