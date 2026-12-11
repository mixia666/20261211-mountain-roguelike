// When the Mountain Calls — tuning, palette and the pass's names. One adventurer (@)
// crosses a seeded mountain pass of nine connected regions, one keyboard turn at a time.
// Every number that shapes play lives here, so the rules can be read in one place.

export const COLS = 60;
export const ROWS = 34;
export const CELL_W = 16;
export const CELL_H = 20;
export const MAP_W = COLS * CELL_W; // 960
export const MAP_H = ROWS * CELL_H; // 680
export const PANEL_X = 976;
export const FIELD_W = 1280;
export const FIELD_H = 720;

export const PLAYER_HP = 10;
export const STEP = 1 / 60;

export const REGION_NAMES = [
  '1 Shepherds Gate', '2 Goat Fell', '3 Old Shrine',
  '4 Lantern Hollow', '5 The Chasm', '6 Stonefoot',
  '7 Curse Hollow', '8 Wolf Dark', '9 The Summit',
];

export const QUEST_KINDS = ['relic', 'curse', 'beast'];
export const QUEST_NAMES = {
  relic: 'Recover the Star Relic',
  curse: 'Break the Curse',
  beast: 'Drive out the Beast',
};

/** Region (0-8) holding each quest's objective, by quest kind. */
export const QUEST_REGION = { relic: 8, curse: 6, beast: 8 };
/** Where the true clue tablet stands, and the region its decoy names. */
export const CLUE_REGION = 2;
export const DECOY_REGION = 5;
/** Where each piece of gear waits, by key. */
export const GEAR_REGION = { rope: 1, lantern: 3, torch: 4, pickaxe: 7 };

export const GEAR_NAMES = {
  rope: 'Rope',
  lantern: 'Lantern',
  torch: 'Torch',
  pickaxe: 'Pickaxe',
};
/** What each piece of gear opens: chasm water, the dark, rubble, the beast. */
export const GEAR_USE = {
  rope: 'Cross the chasm water',
  lantern: 'See in Wolf Dark',
  torch: 'Drive out the beast',
  pickaxe: 'Clear rubble',
};

export const ENEMY = {
  goat: { glyph: 'g', name: 'mountain goat', hp: 3, dmg: 1, sight: 4 },
  wight: { glyph: 'w', name: 'stone wight', hp: 5, dmg: 1, sight: 4 },
  wolf: { glyph: 'W', name: 'grey wolf', hp: 4, dmg: 1, sight: 5 },
  beast: { glyph: 'B', name: 'the Beast', hp: 8, dmg: 2, sight: 5 },
};

export const PALETTE = {
  backdrop: '#0d0f14',
  mapBg: '#141821',
  panel: '#1a1f2b',
  panelEdge: '#2c3547',
  text: '#e8ecf1',
  muted: '#9aa3b2',
  dim: '#6b7484',
  gold: '#f2c94c',
  green: '#7fd08a',
  red: '#e5534b',
  blue: '#6cb6ff',
  purple: '#c39bd3',
  orange: '#e8912d',
  floor: '#c9d1d9',
  wall: '#7a8699',
  pine: '#4e9a51',
  chasm: '#3d7ea6',
  rubble: '#8a7a5c',
  player: '#ffd166',
  goat: '#d8b58a',
  wight: '#b0b7c3',
  wolf: '#9aa3b2',
  beast: '#e5534b',
  relic: '#f2c94c',
  tablet: '#6cb6ff',
  gear: '#7fd08a',
  herb: '#e8912d',
};

export const FONT = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, "Liberation Mono", monospace';
export const BEST_KEY = 'mountain-calls.best';
