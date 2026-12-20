/**
 * How each kind of connection is drawn. Colors are muted so they sit quietly
 * on the ivory background and don't compete with the category colors on the
 * nodes. Personal ties (family, romance, friendship…) are dotted; *uncertain*
 * links are dashed regardless of type (see style.ts).
 */
import type { LinkType } from '../data/linkTypes';

export interface LinkStyle {
  color: string;
  line: 'solid' | 'dotted';
}

export const LINK_STYLES: Record<LinkType, LinkStyle> = {
  shared_member: { color: '#4F5D4A', line: 'solid' },
  recording_credit: { color: '#9A7440', line: 'solid' },
  songwriting: { color: '#7A5C8C', line: 'solid' },
  covered: { color: '#3F6F86', line: 'solid' },
  collaboration: { color: '#A0674B', line: 'solid' },
  toured_with: { color: '#5A8A9A', line: 'solid' },
  opened_for: { color: '#6B8F71', line: 'solid' },
  influence: { color: '#B08A3E', line: 'solid' },
  answer_song: { color: '#9B4D4D', line: 'solid' },
  family: { color: '#6D5A8A', line: 'dotted' },
  married: { color: '#8B5F7A', line: 'dotted' },
  romantic: { color: '#B0607A', line: 'dotted' },
  friendship: { color: '#7D8A5A', line: 'dotted' },
  rivalry: { color: '#A05A3A', line: 'dotted' },
};
