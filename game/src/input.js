// Keyboard input for a turn-based roguelike: every press is one turn, queued in order
// and taken once by the loop, so a press between two frames is never lost and never
// counted twice. Arrows or HJKL move; 1-4 answer an encounter; Space starts or restarts;
// P pauses; R starts a fresh run on a new seed.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

const MOVES = {
  ArrowUp: [0, -1], KeyW: [0, -1], KeyK: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1], KeyJ: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], KeyH: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0], KeyL: [1, 0],
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const CHOICES = { Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Numpad1: 1, Numpad2: 2, Numpad3: 3, Numpad4: 4 };

export function createInput(target) {
  const moves = [];
  const choices = [];
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (MOVES[event.code]) {
      moves.push(MOVES[event.code]);
    } else if (CHOICES[event.code]) {
      choices.push(CHOICES[event.code]);
    } else if (CONFIRM.has(event.code)) {
      actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      actions |= ACTION_RESTART;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('blur', () => {
    moves.length = 0;
    choices.length = 0;
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The queued moves, oldest first; the caller drains them one per turn. */
    takeMoves() {
      return moves.splice(0, moves.length);
    },
    /** The queued encounter choices, oldest first. */
    takeChoices() {
      return choices.splice(0, choices.length);
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
