// The four screenshot scenes behind ?shot=motion|collapse|toolbar|result (with &seed=N).
// Each one plays the real rules forward from a fresh world for a fixed number of steps, so
// the frame is what a short game really looks like and the same seed always gives the same
// frame. The toolbar and top bar are drawn by the renderer in every scene, exactly as in
// live play — nothing here is a mockup.

import { COST, FIELD, STEP } from './config.js';
import { EVENT_WIN } from './world.js';
import { SCREEN_GAME } from './render.js';

/** A beam bridge across the canyon, built with the world's own placeBeam calls. */
function buildBridge(world) {
  if (world.spend(COST.beam)) world.placeBeam(530, 612, 716, 600);
  if (world.spend(COST.beam)) world.placeBeam(700, 600, 892, 612);
}

function runSteps(world, seconds) {
  const steps = Math.round(seconds / STEP);
  let events = 0;
  for (let i = 0; i < steps; i += 1) events |= world.step(STEP);
  return events;
}

export function stageShot(name, world) {
  if (name === 'collapse') {
    // Crate Avalanche: one bomb at the tower's base, then 0.10 s of crates in the air —
    // early enough that the win banner has not covered the scene yet (the win fires
    // at ~0.20 s; at 0.10 s the blast is fresh and most crates are still in frame,
    // at 0.15 s they have already flown mostly out of frame).
    world.loadChallenge(1);
    world.explode(640, 530);
    runSteps(world, 0.10);
    return { screen: SCREEN_GAME, best: 0 };
  }
  if (name === 'toolbar') {
    // Gap Runner in build mode: half a bridge stands, a crate and a wheel wait on the
    // cliffs, and a ghost beam is being dragged down to finish the bridge, with the
    // Beam tool selected in the toolbar.
    world.loadChallenge(0);
    if (world.spend(COST.beam)) world.placeBeam(530, 612, 716, 600);
    if (world.spend(COST.box)) world.placeBox(380, FIELD.groundY - 24);
    if (world.spend(COST.wheel)) world.placeWheel(980, FIELD.groundY - 28);
    world.pointerDown(700, 580);
    world.pointerMove(884, 606);
    return { screen: SCREEN_GAME, best: 0 };
  }
  if (name === 'result') {
    // Gap Runner, won: the bridge stands, the ball has reached the flag, the banner and
    // the confetti are up. The win comes from the real physics, not a placed ball.
    world.loadChallenge(0);
    buildBridge(world);
    world.startPlay();
    const ball = world.state.challengeState.ball;
    if (ball) ball.vx = 300;
    for (let i = 0; i < Math.round(9 / STEP); i += 1) {
      const events = world.step(STEP);
      if (events & EVENT_WIN) break;
    }
    return { screen: SCREEN_GAME, best: 3 };
  }
  // 'motion' (and any other name): Gap Runner mid-crossing — the steel ball rolls over
  // the beam bridge while two more balls drop onto it and bounce along, all while the
  // toolbar shows the build tools. Captured early, before the ball reaches the flag.
  world.loadChallenge(0);
  buildBridge(world);
  if (world.spend(COST.ball)) world.placeBall(620, 470);
  if (world.spend(COST.ball)) world.placeBall(780, 460);
  world.startPlay();
  const ball = world.state.challengeState.ball;
  if (ball) ball.vx = 200;
  runSteps(world, 1.8);
  return { screen: SCREEN_GAME, best: 0 };
}
