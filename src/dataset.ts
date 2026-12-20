/**
 * The real dataset, built from data/*.csv by `npm run data` and bundled with
 * the app (no fetch, no loading state).
 */
import raw from './generated/dataset.json';
import { createIndex } from './data/index.ts';
import type { Dataset } from './data/types.ts';

export const dataIndex = createIndex(raw as unknown as Dataset);
