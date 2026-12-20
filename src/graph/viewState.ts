/**
 * The Network Explorer's view, kept in the page address so a view can be
 * bookmarked or shared:
 *
 *   #/network?types=shared_member,covered&focus=eagles&depth=2&size=connections
 *   #/network?path=eagles,joni-mitchell&isolated=0
 *   #/network?view=matrix&order=connections
 *
 * Anything left at its default is left out of the address.
 */
import { LINK_TYPE_IDS, type LinkType } from '../data/linkTypes';
import { MATRIX_ORDERS, type MatrixOrder } from './matrix';

export type Depth = 1 | 2;

export type ViewMode = 'graph' | 'matrix';

export interface ViewState {
  /** Draw the network as a graph or as a matrix. */
  mode: ViewMode;
  /** Row and column order in the matrix. */
  order: MatrixOrder;
  types: Set<LinkType>;
  /** Show only this artist's neighbourhood. */
  focus: string | null;
  depth: Depth;
  /** Highlight a shortest path between two artists. */
  path: [string, string] | null;
  sizeByConnections: boolean;
  showUnconnected: boolean;
}

export function defaultView(defaultTypes: ReadonlySet<LinkType>): ViewState {
  return { mode: 'graph', order: 'category', types: new Set(defaultTypes), focus: null, depth: 1, path: null, sizeByConnections: false, showUnconnected: true };
}

const isLinkType = (value: string): value is LinkType => (LINK_TYPE_IDS as string[]).includes(value);

/** Read the view from the address. Unknown or malformed values fall back to defaults. */
export function parseView(params: URLSearchParams, defaultTypes: ReadonlySet<LinkType>, artistExists: (id: string) => boolean): ViewState {
  const view = defaultView(defaultTypes);
  const types = params.get('types');
  if (types !== null) view.types = new Set(types === 'none' ? [] : types.split(',').filter(isLinkType));

  const focus = params.get('focus');
  if (focus && artistExists(focus)) view.focus = focus;
  if (params.get('depth') === '2') view.depth = 2;

  const path = params.get('path')?.split(',');
  if (path?.length === 2 && path.every(artistExists) && path[0] !== path[1]) view.path = [path[0]!, path[1]!];
  if (view.path) view.focus = null; // one at a time

  if (params.get('view') === 'matrix') view.mode = 'matrix';
  const order = params.get('order');
  if (order && order in MATRIX_ORDERS) view.order = order as MatrixOrder;
  view.sizeByConnections = params.get('size') === 'connections';
  view.showUnconnected = params.get('isolated') !== '0';
  return view;
}

/** Write the view to address parameters, leaving out defaults. */
export function serializeView(view: ViewState, defaultTypes: ReadonlySet<LinkType>): URLSearchParams {
  const params = new URLSearchParams();
  if (view.mode === 'matrix') params.set('view', 'matrix');
  if (view.order !== 'category') params.set('order', view.order);
  const sameTypes = view.types.size === defaultTypes.size && [...view.types].every((t) => defaultTypes.has(t));
  if (!sameTypes) params.set('types', view.types.size === 0 ? 'none' : LINK_TYPE_IDS.filter((t) => view.types.has(t)).join(','));
  if (view.focus) {
    params.set('focus', view.focus);
    if (view.depth === 2) params.set('depth', '2');
  }
  if (view.path) params.set('path', view.path.join(','));
  if (view.sizeByConnections) params.set('size', 'connections');
  if (!view.showUnconnected) params.set('isolated', '0');
  return params;
}
