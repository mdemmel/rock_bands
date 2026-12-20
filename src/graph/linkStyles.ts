/**
 * How each kind of connection is drawn. The colors are deliberately strong
 * and far apart in hue so that lines can be told apart at a glance; personal
 * ties (family, romance, friendship, rivalry) are also dotted. Uncertain links
 * are dashed regardless of type (see style.ts).
 */
import type { LinkType } from '../data/linkTypes';

export interface LinkStyle {
  color: string;
  line: 'solid' | 'dotted';
}

export const LINK_STYLES: Record<LinkType, LinkStyle> = {
  shared_member: { color: '#1E2A1C', line: 'solid' }, // near-black green
  recording_credit: { color: '#E07B00', line: 'solid' }, // orange
  songwriting: { color: '#7B2FB0', line: 'solid' }, // violet
  covered: { color: '#1565C0', line: 'solid' }, // blue
  collaboration: { color: '#C62828', line: 'solid' }, // red
  toured_with: { color: '#00897B', line: 'solid' }, // teal
  opened_for: { color: '#5B9E1F', line: 'solid' }, // leaf green
  influence: { color: '#C9A000', line: 'solid' }, // mustard
  answer_song: { color: '#D81B7A', line: 'solid' }, // magenta
  family: { color: '#795030', line: 'dotted' }, // brown
  married: { color: '#AD1457', line: 'dotted' }, // crimson
  romantic: { color: '#EC5F8E', line: 'dotted' }, // pink
  friendship: { color: '#2E7D32', line: 'dotted' }, // green
  rivalry: { color: '#616161', line: 'dotted' }, // grey
};

/** Connection types switched off when the network first opens. */
export const INITIALLY_HIDDEN: readonly LinkType[] = ['collaboration'];
