// WRECKYARD physics: circles and oriented boxes under gravity, solved with sequential
// impulses. Bodies collide (circle-circle, circle-box, box-box by SAT), welds pin two bodies
// together at an anchor and hold their relative angle until the strain snaps them, and ropes
// hold two bodies no further apart than their length. Fixed steps only; nothing here reads
// the clock, so the same inputs always give the same simulation.

import { SOLVER } from './config.js';

let nextId = 1;

/** Density in mass units per square pixel, scaled so a crate weighs about 2. */
const DENSITY = 0.001;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function makeCircle(x, y, r, options = {}) {
  const mass = Math.PI * r * r * DENSITY * (options.heavy ? 2.2 : 1);
  const body = {
    id: nextId++,
    shape: 'circle',
    x, y, vx: 0, vy: 0, r,
    angle: 0, av: 0,
    invM: options.static ? 0 : 1 / mass,
    invI: options.static ? 0 : 1 / (0.5 * mass * r * r),
    rest: options.rest ?? 0.25,
    fric: options.fric ?? 0.55,
    color: options.color ?? '#9aa7b5',
    label: options.label ?? '',
    pinned: !!options.static,
    wheel: !!options.wheel,
    hp: 1,
    dead: false,
  };
  body.baseInvM = body.invM;
  body.baseInvI = body.invI;
  return body;
}

export function makeBox(x, y, w, h, angle = 0, options = {}) {
  const mass = w * h * DENSITY * (options.heavy ? 1.6 : 1);
  const body = {
    id: nextId++,
    shape: 'box',
    x, y, vx: 0, vy: 0, w, h,
    angle, av: 0,
    invM: options.static ? 0 : 1 / mass,
    invI: options.static ? 0 : 1 / (mass * (w * w + h * h) / 12),
    rest: options.rest ?? 0.12,
    fric: options.fric ?? 0.7,
    color: options.color ?? '#b07a3e',
    label: options.label ?? '',
    pinned: !!options.static,
    hp: 1,
    dead: false,
    strain: 0,
  };
  body.baseInvM = body.invM;
  body.baseInvI = body.invI;
  return body;
}

export function bodyPoint(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

export function bodyLocal(body, wx, wy) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = wx - body.x;
  const dy = wy - body.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

export function pointVelocity(body, px, py) {
  const rx = px - body.x;
  const ry = py - body.y;
  return { x: body.vx - body.av * ry, y: body.vy + body.av * rx };
}

/** Apply an impulse at a world point; `impulse` is the accumulated magnitude for strain. */
export function applyImpulse(body, px, py, jx, jy) {
  if (body.invM === 0) return 0;
  body.vx += jx * body.invM;
  body.vy += jy * body.invM;
  const rx = px - body.x;
  const ry = py - body.y;
  body.av += body.invI * (rx * jy - ry * jx);
  return Math.hypot(jx, jy);
}

function boxCorners(b) {
  const hw = b.w / 2;
  const hh = b.h / 2;
  return [
    bodyPoint(b, -hw, -hh),
    bodyPoint(b, hw, -hh),
    bodyPoint(b, hw, hh),
    bodyPoint(b, -hw, hh),
  ];
}

function boxAxes(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  return [{ x: c, y: s }, { x: -s, y: c }];
}

function project(corners, ax) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of corners) {
    const d = p.x * ax.x + p.y * ax.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function pointInBox(p, b) {
  const l = bodyLocal(b, p.x, p.y);
  return Math.abs(l.x) <= b.w / 2 + 0.5 && Math.abs(l.y) <= b.h / 2 + 0.5;
}

/** All contacts between two bodies: {px, py, nx, ny, pen, a, b}. Normal points from a to b. */
export function collide(a, b) {
  const contacts = [];
  if (a.invM === 0 && b.invM === 0) return contacts;
  if (a.shape === 'circle' && b.shape === 'circle') {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const min = a.r + b.r;
    if (dist >= min || dist === 0) return contacts;
    contacts.push({ px: a.x + (dx / dist) * a.r, py: a.y + (dy / dist) * a.r, nx: dx / dist, ny: dy / dist, pen: min - dist, a, b });
    return contacts;
  }
  if (a.shape === 'box' && b.shape === 'circle') return collide(b, a).map((c) => ({ ...c, nx: -c.nx, ny: -c.ny, a, b }));
  if (a.shape === 'circle' && b.shape === 'box') {
    const l = bodyLocal(b, a.x, a.y);
    const hw = b.w / 2;
    const hh = b.h / 2;
    const cx = Math.max(-hw, Math.min(hw, l.x));
    const cy = Math.max(-hh, Math.min(hh, l.y));
    const inside = cx === l.x && cy === l.y;
    let nx;
    let ny;
    let pen;
    let px;
    let py;
    if (inside) {
      // Centre inside the box: push it out through the nearest face. The normal (from
      // circle to box) points away from that face, and the depth is face distance + radius.
      const dx = hw - Math.abs(l.x);
      const dy = hh - Math.abs(l.y);
      let fx;
      let fy;
      let face;
      if (dx < dy) { fx = l.x >= 0 ? 1 : -1; fy = 0; face = dx; }
      else { fx = 0; fy = l.y >= 0 ? 1 : -1; face = dy; }
      const c = Math.cos(b.angle);
      const s = Math.sin(b.angle);
      const fwx = fx * c - fy * s;
      const fwy = fx * s + fy * c;
      nx = -fwx; ny = -fwy; // from the circle toward the box
      pen = face + a.r;
      px = a.x + fwx * face; py = a.y + fwy * face;
    } else {
      const wp = bodyPoint(b, cx, cy);
      const dx = wp.x - a.x;
      const dy = wp.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= a.r) return contacts;
      nx = dx / dist; ny = dy / dist; // from the circle toward the box
      pen = a.r - dist;
      px = wp.x; py = wp.y;
    }
    contacts.push({ px, py, nx, ny, pen, a, b });
    return contacts;
  }
  // box-box by SAT on both boxes' axes; contacts are corners found inside the other box.
  const cornersA = boxCorners(a);
  const cornersB = boxCorners(b);
  const axes = [...boxAxes(a), ...boxAxes(b)];
  let bestOverlap = Infinity;
  let bestAxis = null;
  for (const ax of axes) {
    const pa = project(cornersA, ax);
    const pb = project(cornersB, ax);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return contacts;
    if (overlap < bestOverlap) {
      bestOverlap = overlap;
      bestAxis = ax;
    }
  }
  const centre = { x: b.x - a.x, y: b.y - a.y };
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if (nx * centre.x + ny * centre.y < 0) { nx = -nx; ny = -ny; }
  const points = [];
  for (const p of cornersA) if (pointInBox(p, b)) points.push(p);
  for (const p of cornersB) if (pointInBox(p, a)) points.push(p);
  if (points.length === 0) {
    points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  // Keep the two deepest points so a flat stack stays stable instead of tipping.
  points.sort((p, q) => {
    const da = Math.abs((p.x - a.x) * nx + (p.y - a.y) * ny);
    const db = Math.abs((q.x - a.x) * nx + (q.y - a.y) * ny);
    return db - da;
  });
  for (const p of points.slice(0, 2)) {
    contacts.push({ px: p.x, py: p.y, nx, ny, pen: bestOverlap, a, b });
  }
  return contacts;
}

function solveContact(c, dt) {
  const { a, b, nx, ny } = c;
  const va = pointVelocity(a, c.px, c.py);
  const vb = pointVelocity(b, c.px, c.py);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const vn = rvx * nx + rvy * ny;
  const rax = c.px - a.x;
  const ray = c.py - a.y;
  const rbx = c.px - b.x;
  const rby = c.py - b.y;
  const rnA = rax * ny - ray * nx;
  const rnB = rbx * ny - rby * nx;
  const massSum = a.invM + b.invM + a.invI * rnA * rnA + b.invI * rnB * rnB;
  if (massSum === 0) return;
  const rest = vn < -60 ? Math.max(a.rest, b.rest) : 0;
  const target = -vn * (1 + rest);
  let jn = target / massSum;
  if (jn < 0) jn = 0;
  applyImpulse(a, c.px, c.py, -nx * jn, -ny * jn);
  applyImpulse(b, c.px, c.py, nx * jn, ny * jn);
  // Friction, clamped by the normal impulse just applied.
  const tx = -ny;
  const ty = nx;
  const vt = (vb.x - va.x) * tx + (vb.y - va.y) * ty;
  const mu = Math.sqrt(a.fric * b.fric);
  let jt = -vt / massSum;
  jt = Math.max(-mu * jn, Math.min(mu * jn, jt));
  applyImpulse(a, c.px, c.py, -tx * jt, -ty * jt);
  applyImpulse(b, c.px, c.py, tx * jt, ty * jt);
}

function correctContact(c) {
  const { a, b, nx, ny, pen } = c;
  const slop = SOLVER.slop;
  const depth = Math.max(pen - slop, 0);
  if (depth <= 0) return;
  const total = a.invM + b.invM;
  if (total === 0) return;
  const push = (depth * SOLVER.correction) / total;
  a.x -= nx * push * a.invM;
  a.y -= ny * push * a.invM;
  b.x += nx * push * b.invM;
  b.y += ny * push * b.invM;
}

/** A weld pins two bodies at an anchor and holds their relative angle; it snaps past its strength. */
export function makeWeld(a, b, wx, wy, strength, options = {}) {
  return {
    kind: 'weld',
    a, b,
    la: bodyLocal(a, wx, wy),
    lb: bodyLocal(b, wx, wy),
    restAngle: b.angle - a.angle,
    strength: strength ?? 9000,
    strain: 0,
    broken: false,
    // An axle: the anchor holds but the bodies spin freely (wheels on a cart).
    freeSpin: !!options.freeSpin,
  };
}

/** A rope holds two anchor points no further apart than its length. */
export function makeRope(a, b, wx, wy, ux, uy, length) {
  return {
    kind: 'rope',
    a, b,
    la: bodyLocal(a, wx, wy),
    lb: bodyLocal(b, ux, uy),
    length,
    broken: false,
  };
}

function solveWeld(w, dt) {
  const { a, b } = w;
  if (w.broken || a.dead || b.dead) return;
  const pa = bodyPoint(a, w.la.x, w.la.y);
  const pb = bodyPoint(b, w.lb.x, w.lb.y);
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy);
  // Strain is how far the anchors have been pulled apart: it drives the red glow.
  w.strain = Math.max(w.strain * 0.92, Math.min(1, dist / 10));
  // A weld that has been pulled this far apart has already failed: snap it. Stronger
  // welds (to the ground) hold further than beam-to-beam welds. The break is separation,
  // not impulse size: an impulse that corrects a small angle on a long beam is huge in
  // absolute terms yet harmless, so it must never be the thing that snaps a weld.
  if (dist > 8 + w.strength / 1500) {
    w.broken = true;
    return;
  }
  const va = pointVelocity(a, pa.x, pa.y);
  const vb = pointVelocity(b, pb.x, pb.y);
  // Effective mass per axis, INCLUDING the angular terms: the anchor is far from each
  // body's centre, so rotation carries most of the constraint. Leaving the angular terms
  // out underestimates the mass 3-4x, over-applies the impulse, and blows the weld apart.
  const rax = pa.x - a.x;
  const ray = pa.y - a.y;
  const rbx = pb.x - b.x;
  const rby = pb.y - b.y;
  const massX = a.invM + b.invM + a.invI * ray * ray + b.invI * rby * rby;
  const massY = a.invM + b.invM + a.invI * rax * rax + b.invI * rbx * rbx;
  if (massX > 0 || massY > 0) {
    // Velocity: pull the anchors together. Position: a gentle Baumgarte nudge each iteration.
    const bias = 0.12 * dist / Math.max(dt, 0.001);
    const ux = dx / (dist || 1);
    const uy = dy / (dist || 1);
    const jx = massX > 0 ? ((vb.x - va.x) + ux * bias) * -1 / massX : 0;
    const jy = massY > 0 ? ((vb.y - va.y) + uy * bias) * -1 / massY : 0;
    // The impulse goes +J on b and -J on a: that is what closes the gap between them.
    applyImpulse(a, pa.x, pa.y, -jx, -jy);
    applyImpulse(b, pb.x, pb.y, jx, jy);
  }
  // An axle holds the anchor but lets the bodies spin freely: no angle constraint.
  if (w.freeSpin) return;
  // Angle: keep the relative angle at its rest value. This is a velocity constraint with
  // a positional target: each iteration reads the CURRENT relative spin, so the first
  // iteration does the work and the later ones see almost nothing to fix. (A version
  // that only added the positional term over-corrected once per iteration and spun the
  // weld apart.)
  const dAng = wrapAngle(b.angle - a.angle - w.restAngle);
  const angSum = a.invI + b.invI;
  if (angSum > 0 && (Math.abs(dAng) > 0.0005 || Math.abs(b.av - a.av) > 0.001)) {
    const targetAv = -0.2 * dAng / dt;
    const j = (targetAv - (b.av - a.av)) / angSum;
    a.av -= j * a.invI;
    b.av += j * b.invI;
  }
}

function solveRope(r, dt) {
  const { a, b } = r;
  if (r.broken || a.dead || b.dead) return;
  const pa = bodyPoint(a, r.la.x, r.la.y);
  const pb = bodyPoint(b, r.lb.x, r.lb.y);
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= r.length || dist === 0) return;
  const nx = dx / dist;
  const ny = dy / dist;
  const va = pointVelocity(a, pa.x, pa.y);
  const vb = pointVelocity(b, pb.x, pb.y);
  const vn = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
  const rax = pa.x - a.x;
  const ray = pa.y - a.y;
  const rbx = pb.x - b.x;
  const rby = pb.y - b.y;
  const rnA = rax * ny - ray * nx;
  const rnB = rbx * ny - rby * nx;
  const massSum = a.invM + b.invM + a.invI * rnA * rnA + b.invI * rnB * rnB;
  if (massSum === 0) return;
  const j = -(vn + (dist - r.length) * 0.2 / dt) / massSum;
  if (j >= 0) return;
  applyImpulse(a, pa.x, pa.y, -nx * j, -ny * j);
  applyImpulse(b, pb.x, pb.y, nx * j, ny * j);
}

/**
 * One fixed step for every body: gravity, constraints, collisions, integration.
 * `bounds` is {left, right, top, bottom} of the pit the world lets things fall into.
 */
export function stepPhysics(bodies, constraints, dt, gravity, bounds) {
  const sub = SOLVER.substeps;
  const h = dt / sub;
  // Bodies a weld holds together never collide with each other: the joint, not the
  // contact solver, decides where they sit. (A wheel dropped onto a beam overlaps it by
  // a few pixels when the weld forms; letting the contact solver push them apart first
  // launches the whole cart.)
  const welded = new Set();
  for (const c of constraints) {
    if (c.kind === 'weld' && !c.broken) {
      welded.add(`${c.a.id}:${c.b.id}`);
      welded.add(`${c.b.id}:${c.a.id}`);
    }
  }
  for (let s = 0; s < sub; s += 1) {
    for (const body of bodies) {
      if (body.dead || body.invM === 0) continue;
      body.vy += gravity * h;
      body.vx *= 0.9995;
      body.av *= 0.9995;
    }
    for (let i = 0; i < SOLVER.iterations; i += 1) {
      for (const c of constraints) {
        if (c.kind === 'weld') solveWeld(c, h);
        else solveRope(c, h);
      }
    }
    const contacts = [];
    for (let i = 0; i < bodies.length; i += 1) {
      for (let j = i + 1; j < bodies.length; j += 1) {
        const a = bodies[i];
        const b = bodies[j];
        if (a.dead || b.dead) continue;
        if (welded.has(`${a.id}:${b.id}`)) continue;
        contacts.push(...collide(a, b));
      }
    }
    for (let i = 0; i < SOLVER.iterations; i += 1) {
      for (const c of contacts) solveContact(c, h);
    }
    for (const c of contacts) correctContact(c);
    for (const body of bodies) {
      if (body.dead || body.invM === 0) continue;
      body.x += body.vx * h;
      body.y += body.vy * h;
      body.angle = wrapAngle(body.angle + body.av * h);
      if (body.x < bounds.left) { body.x = bounds.left; body.vx = Math.abs(body.vx) * 0.3; }
      if (body.x > bounds.right) { body.x = bounds.right; body.vx = -Math.abs(body.vx) * 0.3; }
      if (body.y < bounds.top) { body.y = bounds.top; body.vy = Math.abs(body.vy) * 0.3; }
      if (body.y > bounds.bottom) {
        body.dead = true; // Fell into the pit: gone, with a thud the world hears.
      }
    }
  }
}
