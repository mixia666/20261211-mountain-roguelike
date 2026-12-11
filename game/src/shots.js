// The screenshot scenes behind ?shot=start|encounter|return|end. Each one plays the real
// rules forward from a fresh world, steered by a breadth-first autopilot that walks the
// same legs a player would — rope, clue, lantern, torch, pickaxe, objective, then home —
// answering encounters with the same choices a player has. The frame is what a real run
// looks like, and the same seed always gives the same frame.
import { EVENT_ENCOUNTER, EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const MAX_STEPS = 400;

/** Where an item of this kind stands, or null once it is taken. */
function itemCell(world, kind) {
  const item = world.items().find((i) => i.kind === kind && !i.taken);
  return item ? { x: item.x, y: item.y } : null;
}

/** The nearest living enemy of this kind, or null. */
function enemyCell(world, kind) {
  const foe = world.enemies().find((e) => e.kind === kind);
  return foe ? { x: foe.x, y: foe.y } : null;
}

/**
 * Answer an open encounter the way a careful player would: raise the torch at the
 * Beast, and otherwise strike the foe down. A shove only buys a turn — a chaser
 * comes straight back — while a dead foe stays dead, so the climb kills what
 * blocks the trail and saves its strength for the way home. (One choice closes
 * the encounter, so the choice itself must be the right one: strike when the foe
 * can be finished, never a shove that leaves it standing in the way.)
 * Returns false when the run ended.
 */
function answerEncounter(world) {
  const foe = world.state.encounter.enemy;
  if (foe.kind === 'beast' && world.hasGear('torch')) {
    world.choose(3);
  } else {
    world.choose(1);
  }
  return !world.state.over;
}

/** True when a living foe stands orthogonally beside the cell: stepping there takes a hit. */
function threatened(world, x, y) {
  for (const foe of world.enemies()) {
    if (Math.abs(foe.x - x) + Math.abs(foe.y - y) === 1) return true;
  }
  return false;
}

/**
 * Shortest open path that stays out of a foe's reach, the target cell excepted.
 * Falls back to null when no safe path exists, so the caller can fight through.
 */
function findPathSafe(world, from, to) {
  const key = (x, y) => `${x},${y}`;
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
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (prev.has(key(nx, ny))) continue;
      if (!world.passable(nx, ny)) continue;
      if (world.enemyAt(nx, ny)) continue;
      if ((nx !== to.x || ny !== to.y) && threatened(world, nx, ny)) continue;
      prev.set(key(nx, ny), cur);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

/**
 * Walk the player to `target` along the shortest open path, answering encounters on the
 * way. Steers around foes, but when the trail makes no progress for a while (a foe
 * shadowing the corridor) it walks straight at the target and fights through instead.
 * Returns 'arrived', 'encounter', 'over' or 'blocked'.
 */
function walkTo(world, target) {
  let fight = 0;
  const visits = new Map();
  for (let step = 0; step < MAX_STEPS; step += 1) {
    if (world.state.over) return 'over';
    if (world.state.encounter) {
      if (!answerEncounter(world)) return 'over';
      continue;
    }
    const p = world.state.player;
    if (p.x === target.x && p.y === target.y) return 'arrived';
    // A cell stepped on three times in one walk is a loop, not progress: a foe is
    // shadowing the corridor. Walk straight at the target and fight through.
    const key = `${p.x},${p.y}`;
    const count = (visits.get(key) ?? 0) + 1;
    visits.set(key, count);
    if (count >= 3 && fight === 0) { fight = 12; visits.clear(); }
    let path = fight === 0 ? findPathSafe(world, { x: p.x, y: p.y }, target) : null;
    if (!path || path.length === 0) path = world.findPath({ x: p.x, y: p.y }, target, fight === 0);
    if ((!path || path.length === 0) && fight === 0) {
      // No way around the foe — a foe can plug a gate. Walk at it and fight through.
      fight = 12;
      path = world.findPath({ x: p.x, y: p.y }, target, false);
    }
    if (!path || path.length === 0) return 'blocked';
    if (fight > 0) fight -= 1;
    const events = world.move(path[0].dx, path[0].dy);
    if (events & EVENT_ENCOUNTER) return 'encounter';
    if (events & (EVENT_OVER | EVENT_WIN)) return 'over';
  }
  return 'blocked';
}

/**
 * Walk straight at the nearest living foe of this kind and step into it, opening an
 * encounter there. No steering around: the point is the fight, and the foe walks
 * toward the player too, so the two meet.
 */
function walkInto(world, kind) {
  for (let step = 0; step < MAX_STEPS; step += 1) {
    if (world.state.over) return 'over';
    if (world.state.encounter) return 'encounter';
    const foe = world.enemies().find((e) => e.kind === kind);
    if (!foe) return 'blocked';
    const p = world.state.player;
    if (Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y) === 1) {
      world.move(Math.sign(foe.x - p.x), Math.sign(foe.y - p.y));
      return world.state.encounter ? 'encounter' : 'over';
    }
    const path = world.findPath({ x: p.x, y: p.y }, { x: foe.x, y: foe.y }, false);
    if (!path || path.length === 0) return 'blocked';
    const events = world.move(path[0].dx, path[0].dy);
    if (events & (EVENT_OVER | EVENT_WIN)) return 'over';
  }
  return 'blocked';
}

/** Walk at most `limit` moves toward `target`. Returns 'arrived', 'encounter', 'over' or 'blocked'. */
function walkSteps(world, target, limit) {
  let fight = 0;
  const visits = new Map();
  for (let step = 0; step < limit; step += 1) {
    if (world.state.over) return 'over';
    if (world.state.encounter) {
      if (!answerEncounter(world)) return 'over';
      continue;
    }
    const p = world.state.player;
    if (p.x === target.x && p.y === target.y) return 'arrived';
    const key = `${p.x},${p.y}`;
    const count = (visits.get(key) ?? 0) + 1;
    visits.set(key, count);
    if (count >= 3 && fight === 0) { fight = 12; visits.clear(); }
    let path = fight === 0 ? findPathSafe(world, { x: p.x, y: p.y }, target) : null;
    if (!path || path.length === 0) path = world.findPath({ x: p.x, y: p.y }, target, fight === 0);
    if ((!path || path.length === 0) && fight === 0) {
      // No way around the foe — a foe can plug a gate. Walk at it and fight through.
      fight = 12;
      path = world.findPath({ x: p.x, y: p.y }, target, false);
    }
    if (!path || path.length === 0) return 'blocked';
    if (fight > 0) fight -= 1;
    const events = world.move(path[0].dx, path[0].dy);
    if (events & EVENT_ENCOUNTER) return 'encounter';
    if (events & (EVENT_OVER | EVENT_WIN)) return 'over';
  }
  return 'blocked';
}

/** Walk to the nearest herb when hurt, so the climb and the way home both start fed. */
function herbRun(world) {
  if (world.state.player.hp > 6) return;
  const herb = itemCell(world, 'herb');
  if (!herb) return;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const reached = walkTo(world, herb);
    if (reached === 'over') return;
    if (reached === 'arrived' || reached === 'blocked') break;
    if (reached === 'encounter' && !answerEncounter(world)) return;
  }
}

/** The shared climb: gear, clue, objective. Returns false when the run ended early. */
function climb(world) {
  const legs = ['gear:rope', 'tablet:true', 'gear:lantern', 'gear:torch', 'gear:pickaxe'];
  for (const kind of legs) {
    const cell = itemCell(world, kind);
    if (!cell) continue;
    // A walk that ends in an encounter has not finished the leg: answer the foe
    // and walk the same leg again, until it is arrived at, blocked, or the run ends.
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const reached = walkTo(world, cell);
      if (reached === 'over') return false;
      if (reached === 'arrived' || reached === 'blocked') break;
      if (reached === 'encounter' && !answerEncounter(world)) return false;
    }
    if (world.state.over) return false;
  }
  // Top up on a herb before the objective when hurt.
  herbRun(world);
  if (world.state.over) return false;
  const quest = world.state.quest;
  if (quest === 'relic') {
    const cell = itemCell(world, 'relic');
    if (cell) {
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const reached = walkTo(world, cell);
        if (reached === 'over') return false;
        if (reached === 'arrived' || reached === 'blocked') break;
        if (reached === 'encounter' && !answerEncounter(world)) return false;
      }
    }
  } else if (quest === 'curse') {
    const cell = itemCell(world, 'curse');
    if (cell) {
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const reached = walkTo(world, cell);
        if (reached === 'over') return false;
        if (reached === 'arrived' || reached === 'blocked') break;
        if (reached === 'encounter' && !answerEncounter(world)) return false;
      }
    }
  } else {
    const reached = walkInto(world, 'beast');
    if (reached === 'encounter') {
      if (!answerEncounter(world)) return false;
      // A strike may not finish it: step in again until it is driven out.
      for (let round = 0; round < 8 && !world.state.questDone && !world.state.over; round += 1) {
        const again = enemyCell(world, 'beast');
        if (!again) break;
        const back = walkInto(world, 'beast');
        if (back === 'encounter' && !answerEncounter(world)) return false;
        if (back !== 'encounter') break;
      }
    }
  }
  return !world.state.over;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * run to show. start: the title over a fresh mountain. encounter: face to face with a
 * goat, the choice open. return: the quest done, the pass changed, wolves in the trail.
 * end: the run's outcome — home, or slain on the way.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'encounter') {
    walkInto(world, 'goat');
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'return') {
    if (!climb(world)) return { screen: world.state.won ? SCREEN_WIN : SCREEN_OVER, best: 0 };
    herbRun(world);
    if (world.state.over) return { screen: SCREEN_OVER, best: 0 };
    // A few steps into the changed pass: far enough to show the banner and the wolves.
    const reached = walkSteps(world, { x: 3, y: 3 }, 14);
    if (reached === 'encounter') answerEncounter(world);
    return { screen: world.state.over ? (world.state.won ? SCREEN_WIN : SCREEN_OVER) : SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    if (!climb(world)) return { screen: SCREEN_OVER, best: 0 };
    herbRun(world);
    if (world.state.over) return { screen: SCREEN_OVER, best: 0 };
    // Walk home, answering whatever blocks the trail, until the run ends.
    for (let round = 0; round < 6 && !world.state.over; round += 1) {
      const reached = walkTo(world, { x: 3, y: 3 });
      if (reached === 'encounter') {
        if (!answerEncounter(world)) break;
        continue;
      }
      break;
    }
    return { screen: world.state.won ? SCREEN_WIN : world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
