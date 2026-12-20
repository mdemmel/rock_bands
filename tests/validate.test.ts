import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { SCHEMA, TABLE_NAMES, type ColumnSpec, type TableName } from '../src/data/schema.ts';
import { loadRawTables } from '../scripts/lib/load.ts';
import { parseCsv } from '../scripts/lib/csv.ts';
import { validate, type RawTables } from '../scripts/lib/validate.ts';

const FIXTURE = join(import.meta.dirname, 'fixtures/valid');
const allImagesExist = () => true;

/** A fresh deep copy of the valid fixture, ready to be broken by a test. */
function fixture(): RawTables {
  return structuredClone(loadRawTables(FIXTURE));
}

function rows(raw: RawTables, table: TableName) {
  return raw[table]!.rows;
}

function errorCodes(raw: RawTables) {
  return validate(raw, { imageExists: allImagesExist })
    .issues.filter((i) => i.severity === 'error')
    .map((i) => `${i.code} ${i.file} ${i.column ?? ''}`.trim());
}

describe('schema', () => {
  it('only references tables that exist', () => {
    for (const table of TABLE_NAMES) {
      for (const col of Object.values(SCHEMA[table].columns as Record<string, ColumnSpec>)) {
        if (col.ref) expect(TABLE_NAMES).toContain(col.ref);
      }
    }
  });
});

describe('validate', () => {
  it('accepts the valid fixture with no errors', () => {
    const result = validate(fixture(), { imageExists: allImagesExist });
    expect(result.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(result.errorCount).toBe(0);
  });

  it('converts cells to typed values', () => {
    const { tables } = validate(fixture(), { imageExists: allImagesExist });
    const cream = tables.artists.find((a) => a.artist_id === 'cream')!;
    expect(cream.active_start).toBe(1966);
    expect(cream.source_ids).toEqual(['src-test']);
    expect(cream.secondary_category_id).toBeNull();
    expect(tables.memberships[0]!.is_founding).toBe(true); // "TRUE" from Excel
    expect(tables.memberships[0]!.certainty).toBe('confirmed'); // blank defaults
    expect(tables.timeline_events[0]!.artist_ids).toEqual(['cream', 'eric-clapton']);
  });

  it('reports a duplicate id', () => {
    const raw = fixture();
    rows(raw, 'songs')[1]!.song_id = 'white-room-cream';
    expect(errorCodes(raw)).toContain('duplicate-key songs.csv song_id');
  });

  it('reports a duplicate composite key', () => {
    const raw = fixture();
    rows(raw, 'playlist_tracks').push({ ...rows(raw, 'playlist_tracks')[0]! });
    expect(errorCodes(raw)).toContain('duplicate-key playlist_tracks.csv playlist_id');
  });

  it('reports a duplicate value in a unique column', () => {
    const raw = fixture();
    rows(raw, 'songs')[1]!.spotify_track_id = 'trk1';
    expect(errorCodes(raw)).toContain('duplicate-value songs.csv spotify_track_id');
  });

  it('reports a reference to an id that does not exist', () => {
    const raw = fixture();
    rows(raw, 'memberships')[0]!.artist_id = 'creem';
    expect(errorCodes(raw)).toContain('unknown-reference memberships.csv artist_id');
  });

  it('checks every id in a multi-valued column', () => {
    const raw = fixture();
    rows(raw, 'facts')[0]!.source_ids = 'src-test; src-missing';
    expect(errorCodes(raw)).toContain('unknown-reference facts.csv source_ids');
  });

  it('checks relationship ends against the table their kind names', () => {
    const raw = fixture();
    rows(raw, 'relationships')[0]!.to_kind = 'person'; // "cream" is not a person
    expect(errorCodes(raw)).toContain('unknown-reference relationships.csv to_id');
  });

  it('rejects a relationship type that does not allow that kind of end', () => {
    const raw = fixture();
    Object.assign(rows(raw, 'relationships')[0]!, { relationship_type: 'married' });
    expect(errorCodes(raw)).toContain('bad-endpoint relationships.csv to_kind');
  });

  it('requires a source unless the claim is marked uncertain', () => {
    const raw = fixture();
    rows(raw, 'credits')[0]!.source_ids = '';
    expect(errorCodes(raw)).toContain('missing-source credits.csv source_ids');

    const ok = fixture();
    Object.assign(rows(ok, 'credits')[0]!, { source_ids: '', certainty: 'uncertain' });
    expect(errorCodes(ok)).toEqual([]);
  });

  it('reports a value outside an enum', () => {
    const raw = fixture();
    rows(raw, 'credits')[0]!.credit_type = 'guitarist';
    expect(errorCodes(raw)).toContain('bad-value credits.csv credit_type');
  });

  it('reports badly formatted cells', () => {
    const raw = fixture();
    Object.assign(rows(raw, 'artists')[0]!, { active_start: '66', spotify_url: 'open.spotify.com/x' });
    rows(raw, 'sources')[0]!.accessed_date = '2026-02-30';
    rows(raw, 'memberships')[0]!.person_id = 'Eric Clapton';
    const codes = errorCodes(raw);
    expect(codes).toContain('bad-value artists.csv active_start');
    expect(codes).toContain('bad-value artists.csv spotify_url');
    expect(codes).toContain('bad-value sources.csv accessed_date');
    expect(codes).toContain('bad-value memberships.csv person_id');
  });

  it('reports an end year before the start year', () => {
    const raw = fixture();
    rows(raw, 'memberships')[0]!.end_year = '1965';
    expect(errorCodes(raw)).toContain('end-before-start memberships.csv end_year');
  });

  it('reports missing required cells, files and columns', () => {
    const raw = fixture();
    rows(raw, 'songs')[0]!.title = '';
    raw.facts = null;
    raw.images = parseCsv('image_id,file\nx,y.jpg\n');
    const codes = errorCodes(raw);
    expect(codes).toContain('required songs.csv title');
    expect(codes).toContain('missing-file facts.csv');
    expect(codes).toContain('missing-column images.csv');
  });

  it('requires a category for non-stub artists only', () => {
    const raw = fixture();
    rows(raw, 'artists')[1]!.category_id = ''; // the stub
    expect(errorCodes(raw)).toEqual([]);
    rows(raw, 'artists')[0]!.category_id = ''; // the complete profile
    expect(errorCodes(raw)).toContain('required artists.csv category_id');
  });

  it('reports image files that are not on disk', () => {
    const result = validate(fixture(), { imageExists: () => false });
    expect(result.issues.map((i) => i.code)).toContain('missing-image-file');
  });

  it('points errors at the spreadsheet row', () => {
    const raw = fixture();
    rows(raw, 'songs')[1]!.artist_id = 'nobody';
    const issue = validate(raw, { imageExists: allImagesExist }).issues.find((i) => i.code === 'unknown-reference')!;
    expect(issue.row).toBe(3); // header is row 1, first data row is row 2
  });

  it('warns, without failing, about incomplete data', () => {
    const raw = fixture();
    rows(raw, 'songs')[1]!.year = '';
    const result = validate(raw, { imageExists: allImagesExist });
    const warnings = result.issues.filter((i) => i.severity === 'warning').map((i) => i.code);
    expect(result.errorCount).toBe(0);
    expect(warnings).toContain('stub-profile');
    expect(warnings).toContain('song-no-year');
  });
});

describe('image credits', () => {
  it('allows a photo without license or source, with a warning', () => {
    const raw = fixture();
    Object.assign(rows(raw, 'images')[0]!, { license: '', license_url: '', source_url: '' });
    const result = validate(raw, { imageExists: allImagesExist });
    expect(result.errorCount).toBe(0);
    expect(result.issues.find((i) => i.code === 'image-no-credit')!.message).toBe('cream-photo has no license or source_url');
  });
});
