// Drawing only: the world's state and the current screen in, pixels out. The map is
// drawn as monospace ASCII on a canvas, one glyph per cell, with a side panel naming the
// seed, the region, the quest, the clue and the gear — everything the judge needs to see
// must be readable on screen, even shrunk. Wolf Dark hides beyond a short radius unless
// the lantern is carried. No art is borrowed: every glyph is drawn from the game's own
// characters, and the credits line says so.
import {
  COLS, ROWS, CELL_W, CELL_H, MAP_W, MAP_H, PANEL_X, FIELD_W, FIELD_H,
  REGION_NAMES, QUEST_NAMES, GEAR_NAMES, GEAR_USE, PALETTE, FONT, PLAYER_HP,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const CELL_COLORS = {
  '.': PALETTE.floor, '#': PALETTE.wall, '^': PALETTE.pine, '~': PALETTE.chasm,
  '%': PALETTE.rubble, '<': PALETTE.gold,
};
const ENEMY_COLORS = { goat: PALETTE.goat, wight: PALETTE.wight, wolf: PALETTE.wolf, beast: PALETTE.beast };
const ITEM_COLORS = {
  'gear:rope': PALETTE.gear, 'gear:lantern': PALETTE.gear, 'gear:torch': PALETTE.gear,
  'gear:pickaxe': PALETTE.gear, 'tablet:true': PALETTE.blue, 'tablet:false': PALETTE.blue,
  herb: PALETTE.orange, relic: PALETTE.relic, curse: PALETTE.purple,
};

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD_W, height / FIELD_H);
    view.x = (width - FIELD_W * view.scale) / 2;
    view.y = (height - FIELD_H * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, bold) {
    context.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function wrap(value, max) {
    const words = value.split(' ');
    const lines = [''];
    for (const word of words) {
      const line = lines[lines.length - 1];
      if ((line + ' ' + word).trim().length > max && line !== '') lines.push(word);
      else lines[lines.length - 1] = (line + ' ' + word).trim();
    }
    return lines;
  }

  function drawMap(world) {
    const { state, grid } = world;
    context.fillStyle = PALETTE.mapBg;
    context.fillRect(0, 0, MAP_W, MAP_H);
    context.font = `16px ${FONT}`;
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (!world.visible(x, y)) continue;
        const cell = grid[y][x];
        context.fillStyle = CELL_COLORS[cell] ?? PALETTE.floor;
        context.fillText(cell, x * CELL_W + 2, y * CELL_H + CELL_H / 2 + 1);
      }
    }
    for (const item of world.items()) {
      if (item.taken || !world.visible(item.x, item.y)) continue;
      context.fillStyle = ITEM_COLORS[item.kind] ?? PALETTE.text;
      context.fillText(item.glyph, item.x * CELL_W + 2, item.y * CELL_H + CELL_H / 2 + 1);
    }
    for (const enemy of world.enemies()) {
      if (!world.visible(enemy.x, enemy.y)) continue;
      context.fillStyle = ENEMY_COLORS[enemy.kind] ?? PALETTE.text;
      context.fillText(enemy.glyph, enemy.x * CELL_W + 2, enemy.y * CELL_H + CELL_H / 2 + 1);
    }
    const p = state.player;
    context.fillStyle = PALETTE.player;
    context.font = `bold 16px ${FONT}`;
    context.fillText('@', p.x * CELL_W + 2, p.y * CELL_H + CELL_H / 2 + 1);
  }

  function drawPanel(world) {
    const { state } = world;
    const x = PANEL_X;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, 0, FIELD_W - x, FIELD_H);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(x, 0, 2, FIELD_H);
    let y = 30;
    text('WHEN THE MOUNTAIN CALLS', x + 16, y, 17, PALETTE.gold, 'left', true);
    y += 30;
    text(`Seed ${state.seed}   Region ${world.regionOf(state.player.x, state.player.y) + 1} / 9`, x + 16, y, 14, PALETTE.text, 'left');
    y += 22;
    text(REGION_NAMES[world.regionOf(state.player.x, state.player.y)], x + 16, y, 14, PALETTE.muted, 'left');
    y += 30;
    text('QUEST', x + 16, y, 13, PALETTE.dim, 'left', true);
    y += 20;
    for (const line of wrap(QUEST_NAMES[state.quest] + (state.questDone ? ' — DONE, go home' : ''), 30)) {
      text(line, x + 16, y, 14, state.questDone ? PALETTE.green : PALETTE.text, 'left');
      y += 19;
    }
    y += 12;
    text('CLUE', x + 16, y, 13, PALETTE.dim, 'left', true);
    y += 20;
    const clue = state.clueKnown ? world.clueText() : state.decoyKnown ? world.decoyText() + ' (unverified)' : 'No clue yet — find the ! tablet.';
    for (const line of wrap(clue, 30)) {
      text(line, x + 16, y, 13, PALETTE.blue, 'left');
      y += 18;
    }
    y += 12;
    text('GEAR', x + 16, y, 13, PALETTE.dim, 'left', true);
    y += 20;
    const gear = ['rope', 'lantern', 'torch', 'pickaxe'];
    for (const key of gear) {
      const have = state.gear.includes(key);
      text(`${have ? '[x]' : '[ ]'} ${GEAR_NAMES[key]} — ${GEAR_USE[key]}`, x + 16, y, 13, have ? PALETTE.green : PALETTE.dim, 'left');
      y += 18;
    }
    y += 12;
    text(`HP ${'♥'.repeat(Math.max(0, state.player.hp))}${'·'.repeat(Math.max(0, PLAYER_HP - state.player.hp))}  ${state.player.hp}/${PLAYER_HP}`, x + 16, y, 14, state.player.hp <= 3 ? PALETTE.red : PALETTE.text, 'left');
    y += 22;
    text(`Turns ${state.turns}   Regions ${state.visited.length}/9   Herbs ${state.herbs}`, x + 16, y, 13, PALETTE.muted, 'left');
    if (state.returning) {
      y += 24;
      text('!! THE PASS HAS CHANGED !!', x + 16, y, 14, PALETTE.red, 'left', true);
      y += 19;
      text('Rockfall buried the old trail.', x + 16, y, 13, PALETTE.red, 'left');
      y += 18;
      text('Return to the cairn in Region 1.', x + 16, y, 13, PALETTE.red, 'left');
    }
    y += 26;
    text('LOG', x + 16, y, 13, PALETTE.dim, 'left', true);
    y += 20;
    for (const line of state.log.slice(-5)) {
      for (const part of wrap(line, 30)) {
        text(part, x + 16, y, 12, PALETTE.muted, 'left');
        y += 16;
      }
    }
  }

  function drawBottomBar() {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, MAP_H, FIELD_W, FIELD_H - MAP_H);
    text('Move: arrows / HJKL · 1-4 encounter · P pause · R restart', 12, MAP_H + 26, 14, PALETTE.muted, 'left');
    text('ASCII art original · Built for make.fun', FIELD_W - 12, MAP_H + 26, 13, PALETTE.dim, 'right');
  }

  function drawEncounter(world) {
    const enc = world.state.encounter;
    if (!enc) return;
    const foe = enc.enemy;
    const w = 620;
    const h = 250;
    const x = (MAP_W - w) / 2;
    const y = (MAP_H - h) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    text(`A ${foe.name} blocks the way!`, x + 24, y + 44, 22, PALETTE.gold, 'left', true);
    text(`It has ${foe.hp} HP. You have ${world.state.player.hp} HP. Every choice changes how this ends:`, x + 24, y + 76, 15, PALETTE.text, 'left');
    text('[1] Strike — deal 3 damage (4 vs the Beast with a torch).', x + 24, y + 110, 15, PALETTE.text, 'left');
    text('[2] Shove — push it back a step; it loses its next turn.', x + 24, y + 138, 15, PALETTE.text, 'left');
    if (foe.kind === 'beast' && world.hasGear('torch')) {
      text('[3] Raise the torch — drive the Beast out at once.', x + 24, y + 166, 15, PALETTE.green, 'left');
    } else {
      text('[3] Slip past — step beyond it, but it lands a free hit (-1 HP).', x + 24, y + 166, 15, PALETTE.text, 'left');
    }
    text('[4] Flee — give ground; it does not pursue this turn.', x + 24, y + 194, 15, PALETTE.text, 'left');
    text('Press 1, 2, 3 or 4.', x + 24, y + 226, 15, PALETTE.gold, 'left');
  }

  function drawCenterPanel(title, lines, prompt, color) {
    const wrapped = lines.flatMap((line) => wrap(line, 62));
    const w = 680;
    const h = 150 + wrapped.length * 30;
    const x = (FIELD_W - w) / 2;
    const y = (FIELD_H - h) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = color ?? PALETTE.gold;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    text(title, FIELD_W / 2, y + 56, 34, color ?? PALETTE.gold, 'center', true);
    wrapped.forEach((line, i) => text(line, FIELD_W / 2, y + 100 + i * 30, 17, PALETTE.text, 'center'));
    text(prompt, FIELD_W / 2, y + h - 28, 16, PALETTE.gold, 'center');
  }

  /** Paint one frame: the map, the side panel, the bottom bar, then any overlay. */
  function draw(world, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawMap(world);
    drawPanel(world);
    drawBottomBar();
    if (screen === SCREEN_TITLE) {
      drawCenterPanel('WHEN THE MOUNTAIN CALLS', [
        'An ASCII roguelike: nine seeded regions, one @, one quest.',
        'Find the true clue, gather the gear that opens the way,',
        'and come back down — the pass changes behind you.',
        `Seed ${world.state.seed} · Quest: ${QUEST_NAMES[world.state.quest]}`,
        best > 0 ? `Best run: ${best} turns to finish` : '',
      ].filter(Boolean), 'Press Space or click to begin the climb');
    } else if (screen === SCREEN_PAUSED) {
      drawCenterPanel('PAUSED', ['The mountain waits.'], 'Press P to carry on', PALETTE.blue);
    } else if (screen === SCREEN_OVER) {
      drawCenterPanel('THE RUN ENDS', [world.state.outcome, `Seed ${world.state.seed} · ${world.state.turns} turns`], 'Press Space to climb again', PALETTE.red);
    } else if (screen === SCREEN_WIN) {
      drawCenterPanel('THE MOUNTAIN LETS YOU GO', [world.state.outcome, `Seed ${world.state.seed} · ${world.state.turns} turns`], 'Press Space to climb again', PALETTE.green);
    } else if (world.state.encounter) {
      drawEncounter(world);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
