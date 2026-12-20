import { createContext, useContext, type ReactNode } from 'react';
import type { DataIndex } from '../data/index.ts';

const DataContext = createContext<DataIndex | null>(null);

/** Makes the dataset available to every page. Tests pass a fixture index. */
export function DataProvider({ index, children }: { index: DataIndex; children: ReactNode }) {
  return <DataContext.Provider value={index}>{children}</DataContext.Provider>;
}

export function useData(): DataIndex {
  const index = useContext(DataContext);
  if (!index) throw new Error('useData() must be used inside <DataProvider>');
  return index;
}
