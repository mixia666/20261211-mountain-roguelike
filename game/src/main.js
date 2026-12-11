// Boot and the one loop: the world is turn-based, so the loop only drains queued key
// presses (one press, one turn) and repaints. Screens: title, play, paused, over, win.
//
// ?seed=N fixes the mountain. ?shot=start|encounter|return|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot — each scene plays the real rules forward from a fresh world.
import { BEST_KEY } from './config.js';
import { createWorld, EVENT_ENCOUNTER, EVENT_OVER, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    announce(`Playing. Seed ${world.state.seed}. Quest: ${world.questName()}.`);
  }

  function finishRun() {
    screen = world.state.won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.won && (best === 0 || world.state.turns < best)) {
      best = world.state.turns;
      saveBest(best);
    }
    announce(world.state.outcome);
  }

  function frame() {
    requestAnimationFrame(frame);
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) startGame();
    else if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen !== SCREEN_PLAY) {
      renderer.draw(world, screen, best);
      return;
    }
    if (world.state.encounter) {
      for (const choice of input.takeChoices()) {
        const events = world.choose(choice);
        if (events & EVENT_OVER || events & EVENT_WIN) finishRun();
        if (!world.state.encounter) break;
      }
      input.takeMoves();
    } else {
      for (const [dx, dy] of input.takeMoves()) {
        const events = world.move(dx, dy);
        if (events & EVENT_ENCOUNTER) break;
        if (events & (EVENT_OVER | EVENT_WIN)) { finishRun(); break; }
      }
    }
    renderer.draw(world, screen, best);
  }

  announce('When the Mountain Calls. Press Space or click to begin the climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
