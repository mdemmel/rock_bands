/**
 * The Cytoscape stylesheet. Nodes take their category color (as a ring
 * around the photo, or as a fill when there is none). Edges take the color of
 * their link type; uncertain links are dashed; arrows only on directed types.
 */
import type { StylesheetJson } from 'cytoscape';
import { LINK_TYPE_IDS } from '../data/linkTypes';
import { LINK_STYLES } from './linkStyles';

const INK = '#262A24';
const IVORY = '#F8F5ED';
const NAV = '#30382F';
const FONT = '"Source Sans 3 Variable", "Helvetica Neue", Arial, sans-serif';

export const NODE_SIZE = 46;
export const UNCONNECTED_SIZE = 30;

export function networkStyle(): StylesheetJson {
  return [
    {
      selector: 'node',
      style: {
        width: 'data(size)',
        height: 'data(size)',
        'background-color': 'data(color)',
        'border-width': 2,
        'border-color': IVORY,
        label: 'data(label)',
        'font-family': FONT,
        'font-size': 11,
        'font-weight': 600,
        color: INK,
        'text-valign': 'bottom',
        'text-margin-y': 5,
        'text-wrap': 'wrap',
        'text-max-width': '110px',
        'text-background-color': IVORY,
        'text-background-opacity': 0.85,
        'text-background-padding': '2px',
        'text-background-shape': 'roundrectangle',
        // Labels disappear when zoomed far out, so the overview isn't a wall of text.
        'min-zoomed-font-size': 7,
        'transition-property': 'opacity',
        'transition-duration': 150,
      },
    },
    {
      selector: 'node.has-image',
      style: {
        'background-image': 'data(image)',
        'background-fit': 'cover',
        'background-clip': 'node',
        'border-width': 4,
        'border-color': 'data(color)',
      },
    },
    {
      selector: 'node.unconnected',
      style: { 'font-size': 10, 'font-weight': 400 },
    },
    {
      selector: 'node.hover',
      style: { 'border-color': NAV, 'border-width': 4, 'z-index': 20 },
    },
    {
      selector: 'node.selected',
      style: { 'border-color': NAV, 'border-width': 5, 'z-index': 30 },
    },
    {
      selector: 'edge',
      style: {
        width: 'data(width)',
        'curve-style': 'bezier',
        'control-point-step-size': 14,
        opacity: 0.9,
        'line-cap': 'round',
        'target-arrow-shape': 'none',
        'arrow-scale': 0.85,
        'transition-property': 'opacity',
        'transition-duration': 150,
      },
    },
    ...LINK_TYPE_IDS.map((type) => ({
      selector: `edge.type-${type}`,
      style: {
        'line-color': LINK_STYLES[type].color,
        'target-arrow-color': LINK_STYLES[type].color,
        'line-style': LINK_STYLES[type].line,
      },
    })),
    { selector: 'edge.directed', style: { 'target-arrow-shape': 'triangle' } },
    {
      selector: 'edge.uncertain',
      style: { 'line-style': 'dashed', 'line-dash-pattern': [6, 4] },
    },
    { selector: 'edge.hover', style: { opacity: 1, 'z-index': 20 } },
    {
      selector: 'edge.selected',
      style: { opacity: 1, 'z-index': 30, 'underlay-color': NAV, 'underlay-opacity': 0.15, 'underlay-padding': 4 },
    },
    { selector: 'node.path', style: { 'border-color': NAV, 'border-width': 4, 'z-index': 25 } },
    { selector: 'edge.path', style: { opacity: 1, 'z-index': 25, 'underlay-color': NAV, 'underlay-opacity': 0.18, 'underlay-padding': 5 } },
    { selector: '.faded', style: { opacity: 0.1 } },
    { selector: 'node.faded', style: { 'text-opacity': 0.35 } },
    { selector: '.hidden', style: { display: 'none' } },
  ];
}
