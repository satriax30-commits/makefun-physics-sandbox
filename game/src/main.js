// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between three screens: title, challenge select, and the game
// itself (build or play, paused, won, help). Leaving the tab pauses a running game.
//
// ?seed=N fixes the scene layouts. ?shot=motion|collapse|toolbar|result (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, CHALLENGES, STEP, TOOL_ORDER } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BOMB, EVENT_BREAK, EVENT_RING, EVENT_THUD, EVENT_WIN, MODE_PLAY } from './world.js';
import { ACTION_CONFIRM, ACTION_GRAVITY, ACTION_HELP, ACTION_MUTE, ACTION_PAUSE, ACTION_RESET, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_GAME, SCREEN_SELECT, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBests() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return Array.isArray(parsed) ? parsed : [0, 0, 0, 0];
  } catch {
    return [0, 0, 0, 0];
  }
}

function saveBests(bests) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(bests));
  } catch {
    // Storage can be off (private windows): bests then last this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, { screen: scene.screen, best: scene.best, bests: readBests(), selected: 0, time: 3 });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let selected = 0;
  let bests = readBests();
  let paused = false;
  let help = false;
  let accumulator = 0;
  let last = performance.now();
  let time = 0;

  const input = createInput(canvas, {
    onToolKey(index) {
      if (screen !== SCREEN_GAME) {
        if (screen === SCREEN_SELECT && index < 4) pickChallenge(index);
        return;
      }
      world.setTool(TOOL_ORDER[index]);
      audio.click();
    },
    onPointerDown(x, y) {
      audio.unlock();
      if (screen === SCREEN_TITLE) {
        screen = SCREEN_SELECT;
        return;
      }
      if (screen === SCREEN_SELECT) {
        const card = Math.floor((x - 80) / 290);
        if (y >= 190 && y <= 450 && card >= 0 && card < 4) pickChallenge(card);
        return;
      }
      if (y >= 648) {
        // Toolbar clicks switch tools.
        const slotW = 62;
        const gap = 8;
        const totalW = 9 * slotW + 8 * gap;
        const startX = (1280 - totalW) / 2;
        const slot = Math.floor((x - startX) / (slotW + gap));
        if (slot >= 0 && slot < 9 && x - startX - slot * (slotW + gap) < slotW) {
          world.setTool(TOOL_ORDER[slot]);
          audio.click();
        }
        return;
      }
      if (y < 52) return; // Top bar is not a tool.
      if (world.state.won) return;
      world.pointerDown(x, y);
    },
    onPointerMove(x, y) {
      if (screen === SCREEN_GAME) world.pointerMove(x, y);
    },
    onPointerUp(x, y) {
      if (screen === SCREEN_GAME) world.pointerUp(x, y);
    },
  });

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function pickChallenge(index) {
    selected = index;
    world.loadChallenge(index);
    bests = readBests();
    paused = false;
    help = false;
    screen = SCREEN_GAME;
    audio.click();
    announce(`${CHALLENGES[index].name}. ${CHALLENGES[index].objective}`);
  }

  function handleEvents(events) {
    if (events & EVENT_BREAK) audio.snap();
    if (events & EVENT_BOMB) audio.boom();
    if (events & EVENT_THUD) audio.thud();
    if (events & EVENT_RING) audio.ring();
    if (events & EVENT_WIN) {
      audio.win();
      const index = CHALLENGES.indexOf(world.state.challenge);
      if (index >= 0 && world.state.stars > (bests[index] ?? 0)) {
        bests[index] = world.state.stars;
        saveBests(bests);
      }
      announce(`Challenge complete, ${world.state.stars} stars.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_HELP) {
      help = !help;
      return;
    }
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE) screen = SCREEN_SELECT;
      else if (screen === SCREEN_SELECT) pickChallenge(selected);
      else if (world.state.mode === MODE_PLAY) { world.stopPlay(); announce('Build mode. Place parts.'); }
      else { world.startPlay(); announce('Physics running.'); }
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_GAME && !world.state.won) {
        paused = !paused;
        announce(paused ? 'Paused.' : 'Playing.');
      } else if (screen === SCREEN_SELECT) {
        screen = SCREEN_TITLE;
      }
      return;
    }
    if (actions & ACTION_RESET) {
      if (screen === SCREEN_GAME) {
        world.reset();
        paused = false;
        announce('Challenge reset.');
      }
      return;
    }
    if (actions & ACTION_GRAVITY) {
      if (screen === SCREEN_GAME) {
        world.cycleGravity();
        announce(`Gravity: ${world.state.gravityName}.`);
      }
    }
  }

  function step() {
    world.setDrive(input.driveHeld);
    const events = world.step(STEP);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    time += dt;
    handleActions();
    if (screen === SCREEN_GAME && !paused && !help) {
      accumulator += dt;
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const index = CHALLENGES.indexOf(world.state.challenge);
    renderer.draw(world.state, {
      screen,
      selected,
      bests,
      best: index >= 0 ? (bests[index] ?? 0) : 0,
      paused,
      help,
      time,
    });
  }

  // Leaving the tab pauses a running game rather than letting things fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_GAME && world.state.mode === MODE_PLAY) {
      paused = true;
      announce('Paused.');
    }
  });

  announce('Wreckyard. Press Enter or click to choose a challenge.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
