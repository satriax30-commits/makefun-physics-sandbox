// WRECKYARD's rules and state, with no drawing and no browser in it: the bodies, the
// constraints, the nine tools, the three challenges plus the open yard, scrap budgets, bombs,
// particles and the win checks. step() advances one fixed step and returns what happened as
// bit flags, so the caller can react (sounds, announcements) without the world knowing
// about screens or speakers.

import {
  BEAM, BOMB, BOX, BALL, CHALLENGES, COST, FIELD, GAP, GRAVITY, GRAVITY_ORDER,
  STEP, TOOL, TOOL_ORDER, WHEEL, ROPE,
} from './config.js';
import { createRandom } from './random.js';
import {
  bodyLocal, bodyPoint, collide, makeBox, makeCircle, makeRope, makeWeld, stepPhysics,
} from './physics.js';

export const EVENT_BREAK = 1;
export const EVENT_BOMB = 2;
export const EVENT_WIN = 4;
export const EVENT_FALL = 8;
export const EVENT_RING = 16;
export const EVENT_THUD = 32;

export const MODE_BUILD = 'build';
export const MODE_PLAY = 'play';

const BOUNDS = { left: -80, right: FIELD.width + 80, top: -400, bottom: FIELD.height + 400 };

function groundSegments() {
  // The ground is two slabs with the canyon gap between them (Gap Runner's whole point).
  return [
    { x0: -80, x1: GAP.left, y: FIELD.groundY },
    { x0: GAP.right, x1: FIELD.width + 80, y: FIELD.groundY },
  ];
}

export function createWorld(random) {
  const bodies = [];
  const constraints = [];
  const particles = [];
  const floaters = [];
  let challenge = CHALLENGES[3];
  let mode = MODE_BUILD;
  let tool = TOOL.beam;
  let gravityName = 'earth';
  let scrap = 200;
  let bombsLeft = 0;
  let elapsed = 0;
  let playTime = 0;
  let won = false;
  let stars = 0;
  let drag = null; // {kind, x0, y0, x, y, body, ...} while the pointer drags
  let ghost = null; // {kind, x0, y0, x, y, ok} preview while placing
  let shake = 0;
  let drive = false;
  let challengeState = {};

  const state = {
    bodies, constraints, particles, floaters,
    get challenge() { return challenge; },
    get mode() { return mode; },
    get tool() { return tool; },
    get gravityName() { return gravityName; },
    get scrap() { return scrap; },
    get bombsLeft() { return bombsLeft; },
    get elapsed() { return elapsed; },
    get playTime() { return playTime; },
    get won() { return won; },
    get stars() { return stars; },
    get drag() { return drag; },
    get ghost() { return ghost; },
    get shake() { return shake; },
    get drive() { return drive; },
    get challengeState() { return challengeState; },
  };

  function addBody(body) {
    bodies.push(body);
    return body;
  }

  function addStaticBox(x, y, w, h, options = {}) {
    const box = makeBox(x, y, w, h, 0, { static: true, ...options });
    return addBody(box);
  }

  function buildGround() {
    for (const seg of groundSegments()) {
      const cx = (seg.x0 + seg.x1) / 2;
      const w = seg.x1 - seg.x0;
      addStaticBox(cx, seg.y + 50, w, 100, { color: '#8a6b46', label: 'ground' });
    }
    // Pit walls and floor, far below, so dropped things vanish instead of bouncing forever.
    addStaticBox((GAP.left + GAP.right) / 2, FIELD.height + 260, GAP.right - GAP.left + 40, 40, { color: '#241a12', label: 'pit' });
  }

  function burst(x, y, count, color, speed, life, size) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const v = speed * (0.3 + random() * 0.7);
      particles.push({
        x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.25,
        life: life * (0.6 + random() * 0.7), maxLife: life,
        size: size * (0.6 + random() * 0.8), color,
        grav: 500,
      });
    }
  }

  function floater(x, y, text, color) {
    floaters.push({ x, y, text, color: color ?? '#f2f4f7', life: 1.4, maxLife: 1.4 });
  }

  function removeBody(body) {
    body.dead = true;
    for (const c of constraints) {
      if (c.a === body || c.b === body) c.broken = true;
    }
  }

  function bodiesNear(x, y, radius) {
    let best = null;
    let bestD = radius;
    for (const body of bodies) {
      if (body.dead || body.pinned) continue;
      const d = Math.hypot(body.x - x, body.y - y);
      const reach = d - (body.shape === 'circle' ? body.r : Math.max(body.w, body.h) / 2);
      if (reach < bestD) { bestD = reach; best = body; }
    }
    return best;
  }

  function weldWheelToBeam(wheel, beam) {
    // A wheel's axle is its centre: if the centre lies within the beam's rectangle (plus
    // the tyre's radius), weld the two there so a cart holds together.
    const l = bodyLocal(beam, wheel.x, wheel.y);
    const cx = Math.max(-beam.w / 2, Math.min(beam.w / 2, l.x));
    const cy = Math.max(-beam.h / 2, Math.min(beam.h / 2, l.y));
    if (Math.hypot(l.x - cx, l.y - cy) > wheel.r + 6) return false;
    constraints.push(makeWeld(wheel, beam, wheel.x, wheel.y, BEAM.breakForce * 2, { freeSpin: true }));
    return true;
  }

  function weldBeamToNeighbours(beam) {
    // A beam welds to any body its ends overlap, at the end point: that is how a bridge
    // becomes one structure instead of a pile of planks. Wheels weld at their axle instead.
    const ends = [
      bodyPoint(beam, -beam.w / 2 + 4, 0),
      bodyPoint(beam, beam.w / 2 - 4, 0),
    ];
    for (const end of ends) {
      for (const other of bodies) {
        if (other === beam || other.dead) continue;
        if (other.label === 'ball') continue; // The payload rolls free: never weld to it.
        if (other.label === 'wheel') {
          weldWheelToBeam(other, beam);
          continue;
        }
        if (other.label === 'ground') {
          // Weld only to the slab the beam's end actually rests on, not to the other slab.
          const l = bodyLocal(other, end.x, end.y);
          if (Math.abs(l.x) <= other.w / 2 && Math.abs(end.y - FIELD.groundY) < 12) {
            constraints.push(makeWeld(beam, other, end.x, end.y, BEAM.breakForce * 2));
          }
          continue;
        }
        if (other.label === 'pit') continue; // Never weld to the pit floor.
        const l = bodyLocal(other, end.x, end.y);
        const inside = other.shape === 'circle'
          ? Math.hypot(l.x, l.y) < other.r + 6
          : Math.abs(l.x) <= other.w / 2 + 6 && Math.abs(l.y) <= other.h / 2 + 6;
        if (inside) {
          constraints.push(makeWeld(beam, other, end.x, end.y, BEAM.breakForce));
          // A beam-to-beam joint gets a second pin at the other beam's nearest end: one
          // pin is a hinge, two pins are a joint that holds its angle.
          if (other.label === 'beam') {
            const otherEnds = [
              bodyPoint(other, -other.w / 2 + 4, 0),
              bodyPoint(other, other.w / 2 - 4, 0),
            ];
            for (const oe of otherEnds) {
              if (Math.hypot(oe.x - end.x, oe.y - end.y) > 2 && Math.hypot(oe.x - end.x, oe.y - end.y) < 40) {
                constraints.push(makeWeld(beam, other, oe.x, oe.y, BEAM.breakForce));
              }
            }
          }
        }
      }
    }
  }

  function placeBeam(x0, y0, x1, y1) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < BEAM.minLength) return null;
    const clamped = Math.min(len, BEAM.maxLength);
    const ang = Math.atan2(y1 - y0, x1 - x0);
    const cx = x0 + (Math.cos(ang) * clamped) / 2;
    const cy = y0 + (Math.sin(ang) * clamped) / 2;
    const beam = makeBox(cx, cy, clamped, BEAM.thickness, ang, { color: '#b07a3e', label: 'beam' });
    addBody(beam);
    weldBeamToNeighbours(beam);
    return beam;
  }

  function placeBox(x, y) {
    return addBody(makeBox(x, y, BOX.size, BOX.size, 0, { color: '#c98f4e', label: 'crate' }));
  }

  function placeBall(x, y) {
    return addBody(makeCircle(x, y, BALL.radius, { color: '#9aa7b5', label: 'ball', rest: 0.35, heavy: true }));
  }

  function placeWheel(x, y) {
    const wheel = addBody(makeCircle(x, y, WHEEL.radius, { color: '#2b2f36', label: 'wheel', wheel: true, fric: 0.95, rest: 0.1 }));
    // A wheel dropped onto a beam bolts to it at the axle, so a cart holds together.
    for (const body of bodies) {
      if (body.label === 'beam' && !body.dead) weldWheelToBeam(wheel, body);
    }
    return wheel;
  }

  function placeRope(x0, y0, x1, y1) {
    const a = bodiesNear(x0, y0, 60);
    const b = bodiesNear(x1, y1, 60);
    if (!a || !b || a === b) return null;
    const len = Math.min(Math.hypot(x1 - x0, y1 - y0), ROPE.maxLength);
    constraints.push(makeRope(a, b, x0, y0, x1, y1, len));
    return true;
  }

  function togglePin(x, y) {
    const body = bodiesNear(x, y, 60);
    if (!body) return null;
    body.pinned = !body.pinned;
    body.invM = body.pinned ? 0 : body.baseInvM;
    body.invI = body.pinned ? 0 : body.baseInvI;
    body.vx = 0; body.vy = 0; body.av = 0;
    return body;
  }

  function explode(x, y) {
    if (mode !== MODE_PLAY) return false;
    if (challenge.id !== 'yard' && bombsLeft <= 0) return false;
    if (challenge.id !== 'yard') bombsLeft -= 1;
    burst(x, y, 26, '#ffb02e', 420, 0.9, 5);
    burst(x, y, 18, '#e5534b', 300, 0.7, 4);
    burst(x, y, 12, '#5a5f6a', 180, 1.2, 7);
    shake = 14;
    for (const body of bodies) {
      if (body.dead || body.invM === 0) continue;
      const dx = body.x - x;
      const dy = body.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist > BOMB.radius || dist === 0) continue;
      const force = BOMB.impulse * (1 - dist / BOMB.radius) * body.invM;
      body.vx += (dx / dist) * force;
      body.vy += (dy / dist) * force - force * 0.35;
      body.av += (random() - 0.5) * 6;
    }
    for (const c of constraints) {
      if (c.kind !== 'weld') continue;
      const pa = bodyPoint(c.a, c.la.x, c.la.y);
      if (Math.hypot(pa.x - x, pa.y - y) < BOMB.radius * 0.7) c.broken = true;
    }
    floater(x, y - 30, 'BOOM!', '#ffb02e');
    return true;
  }

  function eraseAt(x, y) {
    const body = bodiesNear(x, y, 50);
    if (!body || body.label === 'ground' || body.label === 'pit') return false;
    const refund = { beam: COST.beam, crate: COST.box, ball: COST.ball, wheel: COST.wheel }[body.label] ?? 0;
    scrap += refund;
    removeBody(body);
    return true;
  }

  function spend(cost) {
    if (scrap < cost) return false;
    scrap -= cost;
    return true;
  }

  // ---- challenge scenes: fixed layouts from the seeded generator ----

  function loadChallenge(index) {
    bodies.length = 0;
    constraints.length = 0;
    particles.length = 0;
    floaters.length = 0;
    challenge = CHALLENGES[index];
    mode = MODE_BUILD;
    tool = TOOL.beam;
    elapsed = 0;
    playTime = 0;
    won = false;
    stars = 0;
    drag = null;
    ghost = null;
    shake = 0;
    drive = false;
    scrap = challenge.budget;
    bombsLeft = challenge.bombs ?? 0;
    challengeState = {};
    buildGround();
    if (challenge.id === 'gap') {
      // A steel ball waits on a pedestal at the canyon's edge; the flag waits on the
      // right cliff. The ball rolls off the pedestal and onto the player's bridge.
      // The pedestal's top sits above the bridge's top, so the ball lands on the beams
      // instead of catching their end corner.
      challengeState.ball = placeBall(520, FIELD.groundY - BALL.radius - 20);
      challengeState.ball.pinned = true;
      challengeState.ball.invM = 0;
      challengeState.ball.invI = 0;
      addStaticBox(520, FIELD.groundY - 10, 24, 20, { color: '#6b7887', label: 'pedestal' });
      challengeState.flag = { x: 1010, y: FIELD.groundY };
    } else if (challenge.id === 'tower') {
      // Nine crates in a 3x3 tower on a platform over the yard.
      addStaticBox(640, 560, 420, 24, { color: '#6b7887', label: 'platform' });
      challengeState.crates = [];
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 3; col += 1) {
          const crate = placeBox(560 + col * (BOX.size + 2), 560 - 12 - row * (BOX.size + 2));
          challengeState.crates.push(crate);
        }
      }
      mode = MODE_PLAY;
    } else if (challenge.id === 'ramp') {
      // A steep ramp on the left, high on the left and low on the right, with a bell on a
      // post at the bottom right: the cart rolls down to the right and rings it. This
      // challenge fills the canyon, so the cart has a continuous run to the bell.
      addStaticBox((GAP.left + GAP.right) / 2, FIELD.groundY + 50, GAP.right - GAP.left, 100, { color: '#8a6b46', label: 'ground' });
      const ramp = makeBox(300, 480, 560, 22, 0.42, { static: true, color: '#6b7887', label: 'ramp' });
      addBody(ramp);
      challengeState.bell = { x: 1060, y: FIELD.groundY - 50 };
      addStaticBox(1060, FIELD.groundY - 34, 14, 68, { color: '#6b7887', label: 'post' });
      challengeState.startX = 120;
      challengeState.startY = 340;
    } else {
      // Open yard: a few crates, balls and a wheel to play with right away.
      placeBox(300, FIELD.groundY - 24);
      placeBox(348, FIELD.groundY - 24);
      placeBox(324, FIELD.groundY - 72);
      placeBall(520, FIELD.groundY - 22);
      placeBall(560, FIELD.groundY - 22);
      placeWheel(1000, FIELD.groundY - 28);
      placeBeam(900, FIELD.groundY - 8, 1060, FIELD.groundY - 8);
    }
  }

  function startPlay() {
    if (mode === MODE_PLAY) return;
    mode = MODE_PLAY;
    playTime = 0;
    if (challenge.id === 'gap' && challengeState.ball) {
      // Release the ball when play starts.
      const ball = challengeState.ball;
      ball.pinned = false;
      ball.invM = ball.baseInvM;
      ball.invI = ball.baseInvI;
      ball.vx = 260; // A rolling start: enough to climb the bridge's gentle rise.
    }
  }

  function stopPlay() {
    mode = MODE_BUILD;
  }

  function reset() {
    loadChallenge(CHALLENGES.indexOf(challenge));
  }

  function setTool(name) {
    tool = TOOL[name];
    drag = null;
    ghost = null;
  }

  function cycleGravity() {
    const i = GRAVITY_ORDER.indexOf(gravityName);
    gravityName = GRAVITY_ORDER[(i + 1) % GRAVITY_ORDER.length];
  }

  // ---- pointer tools ----

  function pointerDown(x, y) {
    if (challenge.id === 'tower' && mode === MODE_BUILD) startPlay();
    const name = TOOL_ORDER[tool];
    if (name === 'bomb') {
      explode(x, y);
      return;
    }
    if (name === 'grab') {
      const body = bodiesNear(x, y, 70);
      if (body) drag = { kind: 'grab', body, x, y, px: body.x, py: body.y };
      return;
    }
    if (name === 'erase') {
      eraseAt(x, y);
      return;
    }
    if (name === 'pin') {
      togglePin(x, y);
      return;
    }
    if (mode !== MODE_BUILD) return;
    if (name === 'beam' || name === 'rope') {
      drag = { kind: name, x0: x, y0: y, x, y };
      ghost = { kind: name, x0: x, y0: y, x, y, ok: false };
      return;
    }
    if (name === 'box' && spend(COST.box)) placeBox(x, y);
    else if (name === 'ball' && spend(COST.ball)) placeBall(x, y);
    else if (name === 'wheel' && spend(COST.wheel)) placeWheel(x, y);
  }

  function pointerMove(x, y) {
    if (drag && (drag.kind === 'beam' || drag.kind === 'rope')) {
      drag.x = x;
      drag.y = y;
      const len = Math.hypot(x - drag.x0, y - drag.y0);
      ghost = {
        kind: drag.kind, x0: drag.x0, y0: drag.y0, x, y,
        ok: drag.kind === 'beam' ? len >= BEAM.minLength && len <= BEAM.maxLength : len <= ROPE.maxLength,
      };
    }
    if (drag && drag.kind === 'grab') {
      drag.x = x;
      drag.y = y;
    }
  }

  function pointerUp(x, y) {
    if (!drag) return;
    if (drag.kind === 'beam') {
      if (spend(COST.beam)) {
        const beam = placeBeam(drag.x0, drag.y0, x, y);
        if (!beam) scrap += COST.beam;
      }
    } else if (drag.kind === 'rope') {
      if (spend(COST.rope)) {
        const ok = placeRope(drag.x0, drag.y0, x, y);
        if (!ok) scrap += COST.rope;
      }
    }
    drag = null;
    ghost = null;
  }

  // ---- win checks ----

  function checkWin() {
    if (won) return false;
    if (challenge.id === 'gap') {
      const ball = challengeState.ball;
      if (ball && !ball.dead && ball.x > 950 && ball.y < FIELD.groundY + 4 && ball.y > FIELD.groundY - 120) {
        won = true;
        const spent = challenge.budget - scrap;
        stars = spent <= challenge.stars[0] ? 3 : spent <= challenge.stars[1] ? 2 : 1;
        return true;
      }
    } else if (challenge.id === 'tower') {
      const left = challengeState.crates.filter((c) => !c.dead && c.y < 560 && Math.abs(c.x - 640) < 240).length;
      if (left === 0) {
        won = true;
        const used = (challenge.bombs ?? 0) - bombsLeft;
        stars = used <= challenge.stars[0] ? 3 : used <= challenge.stars[1] ? 2 : 1;
        return true;
      }
    } else if (challenge.id === 'ramp') {
      const bell = challengeState.bell;
      if (bell && !challengeState.rung) {
        for (const body of bodies) {
          if (body.dead || body.label === 'ground' || body.label === 'pit' || body.label === 'ramp' || body.label === 'post') continue;
          if (Math.hypot(body.x - bell.x, body.y - bell.y) < 70) {
            challengeState.rung = true;
            won = true;
            stars = playTime <= challenge.stars[0] ? 3 : playTime <= challenge.stars[1] ? 2 : 1;
            burst(bell.x, bell.y, 30, '#ffd94d', 300, 1.1, 5);
            floater(bell.x, bell.y - 60, 'DING! The bell rings!', '#ffd94d');
            return true;
          }
        }
      }
    }
    return false;
  }

  // ---- the step ----

  function step(dt) {
    let events = 0;
    elapsed += dt;
    if (mode === MODE_PLAY) playTime += dt;
    // Drive: holding W spins every wheel in the yard.
    if (drive && mode === MODE_PLAY) {
      for (const body of bodies) {
        if (body.wheel && !body.dead && body.invM !== 0) {
          body.av = Math.min(body.av + (WHEEL.driveTorque * body.invI) * dt, WHEEL.maxSpin);
        }
      }
    }
    // Grab: a soft spring pulls the held body toward the pointer.
    if (drag && drag.kind === 'grab' && mode === MODE_PLAY) {
      const body = drag.body;
      if (!body.dead && body.invM !== 0) {
        body.vx += (drag.x - body.x) * 6 * dt * 60 * 0.2;
        body.vy += (drag.y - body.y) * 6 * dt * 60 * 0.2;
        body.vx *= 0.92;
        body.vy *= 0.92;
      }
    }
    if (mode === MODE_PLAY) {
      const before = bodies.filter((b) => !b.dead).length;
      stepPhysics(bodies, constraints, dt, GRAVITY[gravityName], BOUNDS);
      // Newly broken welds and newly dead bodies are the world's news.
      for (const c of constraints) {
        if (c.kind === 'weld' && c.broken && !c.reported) {
          c.reported = true;
          events |= EVENT_BREAK;
          const p = bodyPoint(c.a, c.la.x, c.la.y);
          burst(p.x, p.y, 10, '#d09a58', 220, 0.6, 4);
        }
      }
      const after = bodies.filter((b) => !b.dead).length;
      if (after < before) events |= EVENT_FALL;
      for (let i = bodies.length - 1; i >= 0; i -= 1) {
        if (bodies[i].dead) bodies.splice(i, 1);
      }
      for (let i = constraints.length - 1; i >= 0; i -= 1) {
        if (constraints[i].broken) constraints.splice(i, 1);
      }
      // A hard landing thuds: any body that just hit the ground fast.
      for (const body of bodies) {
        if (body.invM === 0) continue;
        const speed = Math.hypot(body.vx, body.vy);
        if (speed > 620 && body.y > FIELD.groundY - 60) events |= EVENT_THUD;
      }
      if (checkWin()) {
        events |= EVENT_WIN;
        if (challenge.id === 'ramp') events |= EVENT_RING;
        const flag = challengeState.flag ?? challengeState.bell ?? { x: 640, y: 300 };
        burst(flag.x, flag.y - 40, 40, '#ffd94d', 360, 1.4, 6);
        burst(flag.x, flag.y - 40, 30, '#37c978', 300, 1.4, 5);
        burst(flag.x, flag.y - 40, 20, '#ff7ab8', 260, 1.2, 5);
      }
    }
    // Particles and floaters age whether the world runs or not.
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = floaters.length - 1; i >= 0; i -= 1) {
      const f = floaters[i];
      f.life -= dt;
      f.y -= 26 * dt;
      if (f.life <= 0) floaters.splice(i, 1);
    }
    if (shake > 0) shake = Math.max(0, shake - dt * 30);
    return events;
  }

  function setDrive(value) {
    drive = value;
  }

  loadChallenge(3);

  return {
    state, step, loadChallenge, startPlay, stopPlay, reset, setTool, cycleGravity,
    pointerDown, pointerMove, pointerUp, explode, setDrive, burst, floater, placeBeam,
    placeBox, placeBall, placeWheel, placeRope, addBody, spend,
  };
}
