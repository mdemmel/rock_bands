import type { Fact } from '../../data/types';
import { Cite, CertaintyNote } from './Citations';

export function FactList({ facts }: { facts: Fact[] }) {
  return (
    <ul className="fact-list">
      {facts.map((f) => (
        <li key={f.fact_id}>
          {f.text}
          <CertaintyNote certainty={f.certainty} />
          <Cite ids={f.source_ids} />
        </li>
      ))}
    </ul>
  );
}
