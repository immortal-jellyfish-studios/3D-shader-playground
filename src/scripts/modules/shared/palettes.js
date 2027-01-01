/* Five-colour palettes shared by the honey, soap film and liquid backdrop. */
import { color } from '../../utils/schema.js';

export const PALETTES = [
  { name: 'honey', deep: '#1a1206', mid: '#8a5a12', light: '#e8a33d', hi: '#ffdf9e', low: '#5a2e00' },
  { name: 'lagoon', deep: '#050b18', mid: '#123a5a', light: '#7fd4ff', hi: '#bfeaff', low: '#02121f' },
  { name: 'orchid', deep: '#170519', mid: '#5a1258', light: '#ff7fd0', hi: '#ffc4ec', low: '#2b0030' },
  { name: 'moss', deep: '#0a1408', mid: '#2e5a12', light: '#c4ff7f', hi: '#eaffc4', low: '#03230a' },
];
export const PAL_KEYS = ['palDeep', 'palMid', 'palLight', 'palHi', 'palLow'];
export const paletteSchema = (i) => [
  { section: 'palette' },
  color('palDeep', 'deep', PALETTES[i].deep),
  color('palMid', 'mid', PALETTES[i].mid),
  color('palLight', 'light', PALETTES[i].light),
  color('palHi', 'highlight', PALETTES[i].hi),
  color('palLow', 'shadow', PALETTES[i].low),
];
