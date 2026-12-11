// When the Mountain Calls — the rules, with no drawing and no browser in it.
// A seeded pass of nine connected regions, one @ adventurer, one quest per seed, gear
// that gates danger, and a pass that changes behind you. One keyboard press is one turn:
// the player moves, then every enemy takes its turn. All randomness comes from the seed,
// so the same seed always builds the same mountain.
import {
  COLS, ROWS, PLAYER_HP, REGION_NAMES, QUEST_KINDS, QUEST_NAMES, QUEST_REGION,
  CLUE_REGION, DECOY_REGION, GEAR_REGION, GEAR_NAMES, GEAR_USE, ENEMY,
} from './config.js';
import { createRandom } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WIN = 4;
export const EVENT_QUEST = 8;
export const EVENT_ENCOUNTER = 16;

const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];

function regionOf(x, y) {
  const col = x < 20 ? 0 : x < 40 ? 1 : 2;
  const row = y < 11 ? 0 : y < 22 ? 1 : 2;
  return row * 3 + col;
}

function regionBounds(index) {
  const col = index % 3;
  const row = Math.floor(index / 3);
  return { x0: col * 20 + 1, x1: col * 20 + 19, y0: row * 11 + 1, y1: row * 11 + 10 };
}

/** Breadth-first path; `pass` decides which cells can be stepped on. Returns steps or null. */
export function findPath(grid, from, to, pass) {
  const key = (x, y) => y * COLS + x;
  const prev = new Map();
  const queue = [from];
  prev.set(key(from.x, from.y), null);
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) {
      const steps = [];
      let node = cur;
      while (prev.get(key(node.x, node.y)) !== null) {
        const p = prev.get(key(node.x, node.y));
        steps.unshift({ dx: node.x - p.x, dy: node.y - p.y });
        node = p;
      }
      return steps;
    }
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      if (prev.has(key(nx, ny))) continue;
      if (!pass(nx, ny)) continue;
      prev.set(key(nx, ny), cur);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

export function createWorld(seed) {
  let random = createRandom(seed);
  let grid = [];
  let items = [];
  let enemies = [];
  const gates = { v20: [], v40: [], h11: [], h22: [] };
  const state = {
    seed,
    player: { x: 3, y: 3, hp: PLAYER_HP },
    turns: 0,
    gear: [],
    herbs: 0,
    quest: 'relic',
    questDone: false,
    clueKnown: false,
    decoyKnown: false,
    returning: false,
    over: false,
    won: false,
    outcome: '',
    banner: '',
    log: [],
    encounter: null,
    visited: [0],
  };

  function log(message) {
    state.log.push(message);
    if (state.log.length > 6) state.log.shift();
  }

  function questName() {
    return QUEST_NAMES[state.quest];
  }

  function clueText() {
    const target = REGION_NAMES[QUEST_REGION[state.quest]];
    if (state.quest === 'relic') return `TRUE CLUE: the Star Relic sleeps in ${target} — past the chasm, bring rope.`;
    if (state.quest === 'curse') return `TRUE CLUE: the curse-stone waits in ${target} — only lantern-light reads its breaking word.`;
    return `TRUE CLUE: the Beast dens in ${target} — no blade will do it; bring a torch.`;
  }

  function decoyText() {
    const wrong = REGION_NAMES[DECOY_REGION];
    if (state.quest === 'relic') return `OLD CLUE: "the relic lies in ${wrong}" — weather-worn, and wrong.`;
    if (state.quest === 'curse') return `OLD CLUE: "break the curse in ${wrong}" — weather-worn, and wrong.`;
    return `OLD CLUE: "the Beast dens in ${wrong}" — weather-worn, and wrong.`;
  }

  function randomFloorCell(region) {
    const b = regionBounds(region);
    for (let tries = 0; tries < 40; tries += 1) {
      const x = b.x0 + Math.floor(random() * (b.x1 - b.x0 + 1));
      const y = b.y0 + Math.floor(random() * (b.y1 - b.y0 + 1));
      if (grid[y][x] === '.') return { x, y };
    }
    return { x: b.x0 + 2, y: b.y0 + 2 };
  }

  function generate() {
    random = createRandom(seed);
    grid = [];
    for (let y = 0; y < ROWS; y += 1) grid.push(new Array(COLS).fill('.'));
    // Outer wall.
    for (let x = 0; x < COLS; x += 1) { grid[0][x] = '#'; grid[ROWS - 1][x] = '#'; }
    for (let y = 0; y < ROWS; y += 1) { grid[y][0] = '#'; grid[y][COLS - 1] = '#'; }
    // Region walls: vertical at x=20,40 and horizontal at y=11,22, each with one seeded gate.
    const gateAt = (lo, hi) => lo + 2 + Math.floor(random() * (hi - lo - 3));
    gates.v20 = [gateAt(1, 10), gateAt(12, 21), gateAt(23, 32)];
    gates.v40 = [gateAt(1, 10), gateAt(12, 21), gateAt(23, 32)];
    gates.h11 = [gateAt(1, 19), gateAt(21, 39), gateAt(41, 58)];
    gates.h22 = [gateAt(1, 19), gateAt(21, 39), gateAt(41, 58)];
    for (let y = 1; y < ROWS - 1; y += 1) {
      const band = y < 11 ? 0 : y < 22 ? 1 : 2;
      if (y !== gates.v20[band] && y !== gates.v20[band] + 1) grid[y][20] = '#';
      if (y !== gates.v40[band] && y !== gates.v40[band] + 1) grid[y][40] = '#';
    }
    for (let x = 1; x < COLS - 1; x += 1) {
      const band = x < 20 ? 0 : x < 40 ? 1 : 2;
      if (x !== gates.h11[band] && x !== gates.h11[band] + 1) grid[11][x] = '#';
      if (x !== gates.h22[band] && x !== gates.h22[band] + 1) grid[22][x] = '#';
    }
    // Scattered pines and boulders, kept clear of gates and the cairn.
    for (let region = 0; region < 9; region += 1) {
      const b = regionBounds(region);
      const count = 5 + Math.floor(random() * 4);
      for (let i = 0; i < count; i += 1) {
        const x = b.x0 + Math.floor(random() * (b.x1 - b.x0 + 1));
        const y = b.y0 + Math.floor(random() * (b.y1 - b.y0 + 1));
        if (grid[y][x] !== '.') continue;
        if (x < 5 && y < 5) continue;
        grid[y][x] = random() < 0.55 ? '^' : '#';
      }
    }
    // The chasm: a full-height band of water across region 5 (index 4), crossed only with rope.
    for (let y = 12; y <= 21; y += 1) {
      for (let x = 29; x <= 31; x += 1) grid[y][x] = '~';
    }
    // Rubble on the gate from region 8 (index 7) to region 9 (index 8): needs a pickaxe.
    const rubbleRow = gates.v40[2];
    grid[rubbleRow][40] = '%';
    grid[rubbleRow + 1][40] = '%';
    // The cairn where the run starts, in region 1.
    grid[3][3] = '<';
    state.quest = QUEST_KINDS[seed % 3];
    // Gear, tablets, herbs and the objective.
    items = [];
    const place = (kind, region, glyph) => {
      const cell = randomFloorCell(region);
      items.push({ kind, glyph, x: cell.x, y: cell.y, taken: false });
      return cell;
    };
    place('gear:rope', GEAR_REGION.rope, 'r');
    place('gear:lantern', GEAR_REGION.lantern, 'l');
    place('gear:torch', GEAR_REGION.torch, 't');
    place('gear:pickaxe', GEAR_REGION.pickaxe, 'p');
    place('tablet:true', CLUE_REGION, '!');
    place('tablet:false', DECOY_REGION, '!');
    place('herb', 1, 'h');
    place('herb', 4, 'h');
    place('herb', 7, 'h');
    if (state.quest === 'relic') {
      const cell = randomFloorCell(QUEST_REGION.relic);
      items.push({ kind: 'relic', glyph: '*', x: cell.x, y: cell.y, taken: false });
    } else if (state.quest === 'curse') {
      const cell = randomFloorCell(QUEST_REGION.curse);
      items.push({ kind: 'curse', glyph: '&', x: cell.x, y: cell.y, taken: false });
    }
    // Enemies: goats early, wights deep, the Beast on the summit for a beast quest.
    // Each foe keeps to its home ground: it chases only while it is still near
    // where it spawned, so a goat will not follow you across the mountain.
    enemies = [];
    const spawnEnemy = (kind, region) => {
      const cell = randomFloorCell(region);
      enemies.push({ kind, ...ENEMY[kind], x: cell.x, y: cell.y, hx: cell.x, hy: cell.y, skip: false });
    };
    spawnEnemy('goat', 1);
    spawnEnemy('goat', 2);
    spawnEnemy('wight', 4);
    spawnEnemy('wight', 7);
    if (state.quest === 'beast') {
      const cell = randomFloorCell(8);
      enemies.push({ kind: 'beast', ...ENEMY.beast, x: cell.x, y: cell.y, hx: cell.x, hy: cell.y, skip: false });
    } else {
      spawnEnemy('wight', 8);
    }
    state.player = { x: 3, y: 3, hp: PLAYER_HP };
    state.turns = 0;
    state.gear = [];
    state.herbs = 0;
    state.questDone = false;
    state.clueKnown = false;
    state.decoyKnown = false;
    state.returning = false;
    state.over = false;
    state.won = false;
    state.outcome = '';
    state.banner = '';
    state.log = [];
    state.encounter = null;
    state.visited = [0];
    log(`Seed ${seed}. Quest: ${questName()}.`);
    log('Find the true clue — and mind the gear you carry.');
  }

  function hasGear(key) {
    return state.gear.includes(key);
  }

  function passable(x, y) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return false;
    const cell = grid[y][x];
    if (cell === '#' || cell === '^') return false;
    if (cell === '~') return hasGear('rope');
    if (cell === '%') return hasGear('pickaxe');
    return true;
  }

  function enemyAt(x, y) {
    return enemies.find((e) => e.x === x && e.y === y) ?? null;
  }

  function itemAt(x, y) {
    return items.find((i) => !i.taken && i.x === x && i.y === y) ?? null;
  }

  function markVisited() {
    const region = regionOf(state.player.x, state.player.y);
    if (!state.visited.includes(region)) state.visited.push(region);
  }

  /** The pass changes behind you: the old trail is buried, a new gap opens west, wolves move in. */
  function triggerReturn() {
    state.returning = true;
    state.questDone = true;
    state.banner = 'THE PASS HAS CHANGED';
    // Bury the gate from Lantern Hollow down to Wolf Dark with rubble.
    const gateCol = gates.h22[1];
    grid[22][gateCol] = '%';
    grid[22][gateCol + 1] = '%';
    // A new gap opens in the west wall of Wolf Dark, into Stonefoot.
    const gapRow = 24 + Math.floor(random() * 7);
    grid[gapRow][20] = '.';
    const spawnWolf = (region) => {
      const cell = randomFloorCell(region);
      enemies.push({ kind: 'wolf', ...ENEMY.wolf, x: cell.x, y: cell.y, hx: cell.x, hy: cell.y, skip: false });
    };
    spawnWolf(6);
    spawnWolf(7);
    spawnWolf(4);
    log('Rockfall! The old trail is buried.');
    log('A gap opens west — the pass has changed. Wolves move in.');
    log('Return to the cairn in Region 1 to finish the run.');
  }

  function die(cause) {
    state.over = true;
    state.won = false;
    state.outcome = `Slain by ${cause} in Region ${regionOf(state.player.x, state.player.y) + 1} after ${state.turns} turns. Quest ${state.questDone ? 'done, but the mountain kept you' : 'unfinished'}.`;
    log(state.outcome);
  }

  function win() {
    state.over = true;
    state.won = true;
    state.outcome = `${questName()} — done in ${state.turns} turns, ${state.visited.length} of 9 regions seen, ${state.gear.length} pieces of gear carried home.`;
    log('THE MOUNTAIN LETS YOU GO.');
    log(state.outcome);
  }

  function pickUp(item) {
    item.taken = true;
    if (item.kind.startsWith('gear:')) {
      const key = item.kind.slice(5);
      state.gear.push(key);
      log(`Picked up ${GEAR_NAMES[key]} — ${GEAR_USE[key]}.`);
      return EVENT_NONE;
    }
    if (item.kind === 'herb') {
      state.herbs += 1;
      state.player.hp = Math.min(PLAYER_HP, state.player.hp + 3);
      log('Herb eaten: +3 HP.');
      return EVENT_NONE;
    }
    if (item.kind === 'tablet:true') {
      state.clueKnown = true;
      log(clueText());
      return EVENT_NONE;
    }
    if (item.kind === 'tablet:false') {
      state.decoyKnown = true;
      log(decoyText());
      return EVENT_NONE;
    }
    if (item.kind === 'relic') {
      log('The Star Relic is yours — it hums like a struck bell.');
      triggerReturn();
      return EVENT_QUEST;
    }
    if (item.kind === 'curse') {
      if (!hasGear('lantern')) {
        item.taken = false;
        log("The stone's words are lost in the dark — you need a lantern.");
        return EVENT_NONE;
      }
      log('Lantern-light reads the breaking word. The curse lifts like fog.');
      triggerReturn();
      return EVENT_QUEST;
    }
    return EVENT_NONE;
  }

  function enemiesAct() {
    for (const enemy of enemies) {
      if (state.over) break;
      if (enemy.skip) { enemy.skip = false; continue; }
      const dx = state.player.x - enemy.x;
      const dy = state.player.y - enemy.y;
      const dist = Math.abs(dx) + Math.abs(dy);
      if (dist === 1) {
        state.player.hp -= enemy.dmg;
        log(`${enemy.name} hits you for ${enemy.dmg}. HP ${Math.max(0, state.player.hp)}/${PLAYER_HP}.`);
        if (state.player.hp <= 0) die(enemy.name);
        continue;
      }
      if (dist > enemy.sight) continue;
      // A foe will not follow you far from its home ground: past its leash it
      // holds where it stands, so a chase can be broken by putting ground between you.
      if (Math.abs(enemy.x - enemy.hx) + Math.abs(enemy.y - enemy.hy) > 8) continue;
      // One greedy step toward the player: the neighbour that closes the distance
      // most, horizontal first, so a foe walks at you instead of shadowing your row.
      // A foe that cannot close the distance holds its ground.
      let best = null;
      let bestDist = dist;
      for (const [sx, sy] of [[-Math.sign(dx), 0], [Math.sign(dx), 0], [0, -Math.sign(dy)], [0, Math.sign(dy)]]) {
        if (sx === 0 && sy === 0) continue;
        const nx = enemy.x + sx;
        const ny = enemy.y + sy;
        if (!passable(nx, ny) || enemyAt(nx, ny)) continue;
        if (nx === state.player.x && ny === state.player.y) continue;
        const d = Math.abs(state.player.x - nx) + Math.abs(state.player.y - ny);
        if (d < bestDist) { bestDist = d; best = { x: nx, y: ny }; }
      }
      if (best) { enemy.x = best.x; enemy.y = best.y; }
    }
  }

  /**
   * One turn: move one cell. Bumping a foe opens an encounter instead of moving;
   * a blocked step costs no turn. Returns event flags.
   */
  function move(dx, dy) {
    if (state.over || state.encounter) return EVENT_NONE;
    const nx = state.player.x + dx;
    const ny = state.player.y + dy;
    const foe = enemyAt(nx, ny);
    if (foe) {
      state.encounter = { enemy: foe, fromX: state.player.x, fromY: state.player.y };
      log(`A ${foe.name} blocks the way — choose: [1] Strike [2] Shove [3] ${foe.kind === 'beast' && hasGear('torch') ? 'Raise torch' : 'Slip past'} [4] Flee.`);
      return EVENT_ENCOUNTER;
    }
    if (!passable(nx, ny)) {
      const cell = grid[ny] ? grid[ny][nx] : '#';
      if (cell === '~') log('Chasm water — you need rope to cross.');
      else if (cell === '%') log('Rubble blocks the way — you need a pickaxe.');
      else log('The mountain does not let you pass there.');
      return EVENT_NONE;
    }
    if (grid[ny][nx] === '%') {
      grid[ny][nx] = '.';
      log('Pickaxe clears the rubble.');
    }
    state.player.x = nx;
    state.player.y = ny;
    state.turns += 1;
    markVisited();
    let events = EVENT_NONE;
    const item = itemAt(nx, ny);
    if (item) events |= pickUp(item);
    if (state.over) return events | EVENT_WIN;
    // The cairn, once the quest is done, ends the run.
    if (grid[ny][nx] === '<' && state.returning) {
      win();
      return events | EVENT_WIN;
    }
    enemiesAct();
    if (state.over) events |= EVENT_OVER;
    return events;
  }

  /**
   * Resolve the open encounter. 1 Strike, 2 Shove, 3 Torch/Slip past, 4 Flee.
   * Each choice changes how the fight ends: strike trades blows, shove buys a free
   * step, slipping past costs a free hit, fleeing gives ground but no harm.
   */
  function choose(option) {
    const enc = state.encounter;
    if (!enc) return EVENT_NONE;
    const foe = enc.enemy;
    let events = EVENT_NONE;
    if (option === 1) {
      const dmg = foe.kind === 'beast' && hasGear('torch') ? 4 : 3;
      foe.hp -= dmg;
      log(`You strike the ${foe.name} for ${dmg}.`);
      if (foe.hp <= 0) {
        enemies.splice(enemies.indexOf(foe), 1);
        log(`The ${foe.name} falls.`);
        if (foe.kind === 'beast') {
          log('The Beast is driven out — the mountain is quiet.');
          triggerReturn();
          events |= EVENT_QUEST;
        }
      } else {
        state.player.hp -= foe.dmg;
        log(`It answers for ${foe.dmg}. HP ${Math.max(0, state.player.hp)}/${PLAYER_HP}.`);
        if (state.player.hp <= 0) die(foe.name);
      }
    } else if (option === 2) {
      const dx = Math.sign(foe.x - state.player.x);
      const dy = Math.sign(foe.y - state.player.y);
      const tx = foe.x + dx;
      const ty = foe.y + dy;
      if (passable(tx, ty) && !enemyAt(tx, ty) && !(tx === state.player.x && ty === state.player.y)) {
        foe.x = tx;
        foe.y = ty;
        foe.skip = true;
        log(`You shove the ${foe.name} back — it loses its footing.`);
      } else {
        log(`No room to shove — the ${foe.name} holds its ground.`);
        state.player.hp -= foe.dmg;
        if (state.player.hp <= 0) die(foe.name);
      }
    } else if (option === 3) {
      if (foe.kind === 'beast' && hasGear('torch')) {
        enemies.splice(enemies.indexOf(foe), 1);
        log('You raise the torch. The Beast turns and runs for the high crags.');
        triggerReturn();
        events |= EVENT_QUEST;
      } else {
        const dx = Math.sign(foe.x - state.player.x);
        const dy = Math.sign(foe.y - state.player.y);
        const tx = foe.x + dx;
        const ty = foe.y + dy;
        if (passable(tx, ty) && !enemyAt(tx, ty)) {
          state.player.x = tx;
          state.player.y = ty;
          state.turns += 1;
          markVisited();
          state.player.hp -= 1;
          log('You slip past — it catches your arm as you go. -1 HP.');
          if (state.player.hp <= 0) die(foe.name);
        } else {
          log('No way past — the way is shut.');
        }
      }
    } else if (option === 4) {
      const dx = Math.sign(state.player.x - foe.x);
      const dy = Math.sign(state.player.y - foe.y);
      const tx = state.player.x + dx;
      const ty = state.player.y + dy;
      if (passable(tx, ty) && !enemyAt(tx, ty)) {
        state.player.x = tx;
        state.player.y = ty;
        state.turns += 1;
        foe.skip = true;
        log('You give ground. The foe does not pursue — this turn.');
      } else {
        log('No room to fall back.');
      }
    }
    state.encounter = null;
    if (state.over) return events | EVENT_OVER;
    enemiesAct();
    if (state.over) events |= EVENT_OVER;
    return events;
  }

  /** A cell is hidden in Wolf Dark without a lantern beyond a short radius. */
  function visible(x, y) {
    if (regionOf(x, y) !== 7 || hasGear('lantern')) return true;
    const dx = Math.abs(x - state.player.x);
    const dy = Math.abs(y - state.player.y);
    return dx <= 5 && dy <= 4;
  }

  function reset() {
    generate();
  }

  generate();
  return {
    state, grid, gates, reset, move, choose, passable, enemyAt, itemAt, regionOf,
    visible,
    /** Shortest open path; with `avoidEnemies`, enemy cells count as blocked (never the target). */
    findPath: (from, to, avoidEnemies) => findPath(grid, from, to,
      (x, y) => passable(x, y) && (!avoidEnemies || !enemyAt(x, y) || (x === to.x && y === to.y))),
    questName, clueText, decoyText, hasGear, enemies: () => enemies, items: () => items,
  };
}
