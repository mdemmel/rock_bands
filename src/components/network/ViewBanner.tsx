/**
 * A strip above the graph saying what it is showing when that isn't
 * "everything": a neighbourhood, or a path between two artists.
 */
import { useData } from '../../context/DataContext';
import type { PathStep } from '../../graph/explore';
import type { Depth } from '../../graph/viewState';

interface ViewBannerProps {
  focus: string | null;
  depth: Depth;
  scopeSize: number;
  scopeEdgeCount: number;
  path: [string, string] | null;
  steps: PathStep[] | null;
  onDepthChange: (depth: Depth) => void;
  onClearFocus: () => void;
  onClearPath: () => void;
}

export function ViewBanner(props: ViewBannerProps) {
  const { focus, depth, scopeSize, path, steps } = props;
  const data = useData();
  const name = (id: string) => data.artist(id)?.name ?? id;

  if (path) {
    return (
      <div className="view-banner" role="status">
        <p>
          {steps === null ? (
            <>
              No path between <strong>{name(path[0])}</strong> and <strong>{name(path[1])}</strong> with the connection types switched
              on.
            </>
          ) : (
            <>
              <strong>{name(path[0])}</strong> to <strong>{name(path[1])}</strong>: {steps.length}{' '}
              {steps.length === 1 ? 'step' : 'steps'}
            </>
          )}
        </p>
        <button type="button" className="link-button" onClick={props.onClearPath}>
          Clear path
        </button>
      </div>
    );
  }

  if (focus) {
    const others = scopeSize - 1;
    return (
      <div className="view-banner" role="status">
        <p>
          <strong>{name(focus)}</strong>{' '}
          {others === 0 ? 'has no connections of the types switched on.' : `and the ${others} ${others === 1 ? 'artist' : 'artists'} within`}
        </p>
        {others > 0 || depth === 2 ? (
          <div className="view-banner__depth" role="group" aria-label="How far to look">
            {([1, 2] as const).map((d) => (
              <button
                key={d}
                type="button"
                className={`view-banner__step${depth === d ? ' is-active' : ''}`}
                aria-pressed={depth === d}
                onClick={() => props.onDepthChange(d)}
              >
                {d === 1 ? '1 step' : '2 steps'}
              </button>
            ))}
          </div>
        ) : null}
        <button type="button" className="link-button" onClick={props.onClearFocus}>
          Show everyone
        </button>
      </div>
    );
  }

  return null;
}
