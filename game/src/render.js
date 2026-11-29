// WRECKYARD's painter: one canvas, one logical 1280x720 field, scaled to the window.
// Sky, hills, ground and the canyon, every body with a material look (wood grain, steel,
// crate planks, tyre spokes), ropes that sag, particles, the build toolbar, the top bar and
// the title / challenge-select / win screens. Nothing here changes the simulation.

import { createRandom } from './random.js';
import {
  FIELD, GAP, GRAVITY_LABEL, PALETTE, TOOL, TOOL_KEY, TOOL_NAME, TOOL_ORDER,
} from './config.js';
import { MODE_BUILD } from './world.js';
import { bodyPoint } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_SELECT = 'select';
export const SCREEN_GAME = 'game';

const clouds = (() => {
  const random = createRandom(11);
  const list = [];
  for (let i = 0; i < 7; i += 1) {
    list.push({ x: random() * FIELD.width, y: 40 + random() * 130, s: 0.6 + random() * 0.9, v: 4 + random() * 6 });
  }
  return list;
})();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function star(ctx, x, y, r, fill) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(ang) * rad;
    const py = y + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    canvas.width = Math.round(FIELD.width * scale);
    canvas.height = Math.round(FIELD.height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function drawSky(t) {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.55, PALETTE.skyMid);
    grad.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sun.
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(1120, 90, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 217, 77, 0.25)';
    ctx.beginPath();
    ctx.arc(1120, 90, 62, 0, Math.PI * 2);
    ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (const cloud of clouds) {
      const cx = ((cloud.x + t * cloud.v) % (FIELD.width + 200)) - 100;
      ctx.beginPath();
      ctx.ellipse(cx, cloud.y, 46 * cloud.s, 16 * cloud.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 30 * cloud.s, cloud.y + 4, 34 * cloud.s, 13 * cloud.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 32 * cloud.s, cloud.y + 5, 30 * cloud.s, 12 * cloud.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hills, two layers.
    ctx.fillStyle = PALETTE.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 16) {
      ctx.lineTo(x, FIELD.groundY - 70 - Math.sin(x * 0.006 + 1.2) * 34);
    }
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.hillNear;
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 16) {
      ctx.lineTo(x, FIELD.groundY - 34 - Math.sin(x * 0.011 + 4.0) * 18);
    }
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
  }

  function drawGround() {
    // The canyon pit: dark, so a dropped ball reads as lost.
    ctx.fillStyle = PALETTE.pit;
    ctx.fillRect(GAP.left, FIELD.groundY, GAP.right - GAP.left, FIELD.height - FIELD.groundY);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(GAP.left, FIELD.groundY, 10, FIELD.height - FIELD.groundY);
    ctx.fillRect(GAP.right - 10, FIELD.groundY, 10, FIELD.height - FIELD.groundY);
    // Ground slabs.
    for (const [x0, x1] of [[-80, GAP.left], [GAP.right, FIELD.width + 80]]) {
      ctx.fillStyle = PALETTE.groundDirt;
      ctx.fillRect(x0, FIELD.groundY, x1 - x0, FIELD.height - FIELD.groundY);
      ctx.fillStyle = PALETTE.groundTop;
      ctx.fillRect(x0, FIELD.groundY, x1 - x0, 12);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      for (let x = x0 + 26; x < x1; x += 74) {
        ctx.fillRect(x, FIELD.groundY + 22, 26, 5);
        ctx.fillRect(x + 12, FIELD.groundY + 40, 18, 5);
      }
    }
    // Danger stripes on the canyon lips.
    for (const lip of [GAP.left - 26, GAP.right]) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(lip, FIELD.groundY, 26, 10);
      ctx.clip();
      ctx.fillStyle = '#f2c94c';
      ctx.fillRect(lip, FIELD.groundY, 26, 10);
      ctx.fillStyle = '#20242e';
      for (let i = -1; i < 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(lip + i * 14, FIELD.groundY + 10);
        ctx.lineTo(lip + i * 14 + 7, FIELD.groundY);
        ctx.lineTo(lip + i * 14 + 14, FIELD.groundY);
        ctx.lineTo(lip + i * 14 + 7, FIELD.groundY + 10);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawBeam(body, strain) {
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle);
    const hw = body.w / 2;
    const hh = body.h / 2;
    const grad = ctx.createLinearGradient(0, -hh, 0, hh);
    grad.addColorStop(0, PALETTE.woodLight);
    grad.addColorStop(0.5, strain > 0.45 ? '#c96a3e' : PALETTE.wood);
    grad.addColorStop(1, PALETTE.woodDark);
    ctx.fillStyle = grad;
    roundRect(ctx, -hw, -hh, body.w, body.h, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60, 35, 10, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Grain lines and end bolts.
    ctx.strokeStyle = 'rgba(90, 55, 18, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-hw + 6, -2);
    ctx.lineTo(hw - 6, -2);
    ctx.moveTo(-hw + 6, 3);
    ctx.lineTo(hw - 6, 3);
    ctx.stroke();
    ctx.fillStyle = '#5a3a16';
    ctx.beginPath();
    ctx.arc(-hw + 8, 0, 2.5, 0, Math.PI * 2);
    ctx.arc(hw - 8, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    if (strain > 0.45) {
      ctx.fillStyle = `rgba(229, 83, 75, ${Math.min(0.55, strain * 0.7)})`;
      roundRect(ctx, -hw, -hh, body.w, body.h, 4);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCrate(body) {
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle);
    const hw = body.w / 2;
    const hh = body.h / 2;
    ctx.fillStyle = PALETTE.crate;
    ctx.fillRect(-hw, -hh, body.w, body.h);
    ctx.strokeStyle = PALETTE.crateDark;
    ctx.lineWidth = 3;
    ctx.strokeRect(-hw, -hh, body.w, body.h);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hw, -hh);
    ctx.lineTo(hw, hh);
    ctx.moveTo(hw, -hh);
    ctx.lineTo(-hw, hh);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(-hw, -hh, body.w, 6);
    ctx.restore();
  }

  function drawBall(body) {
    const grad = ctx.createRadialGradient(body.x - 7, body.y - 8, 2, body.x, body.y, body.r + 2);
    grad.addColorStop(0, PALETTE.steelLight);
    grad.addColorStop(0.55, PALETTE.steel);
    grad.addColorStop(1, PALETTE.steelDark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(body.x, body.y, body.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 48, 60, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.arc(body.x - 7, body.y - 8, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawWheel(body) {
    ctx.fillStyle = PALETTE.rubber;
    ctx.beginPath();
    ctx.arc(body.x, body.y, body.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#17191e';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = '#8b93a3';
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i += 1) {
      const a = body.angle + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.moveTo(body.x, body.y);
      ctx.lineTo(body.x + Math.cos(a) * (body.r - 5), body.y + Math.sin(a) * (body.r - 5));
      ctx.stroke();
    }
    ctx.fillStyle = '#c8d2dd';
    ctx.beginPath();
    ctx.arc(body.x, body.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBody(body, strain) {
    if (body.label === 'ground' || body.label === 'pit') return; // Drawn by drawGround().
    if (body.label === 'platform' || body.label === 'ramp' || body.label === 'post') {
      // Static steelwork: the tower platform, the ramp and the bell post.
      ctx.save();
      ctx.translate(body.x, body.y);
      ctx.rotate(body.angle);
      const grad = ctx.createLinearGradient(0, -body.h / 2, 0, body.h / 2);
      grad.addColorStop(0, PALETTE.steelLight);
      grad.addColorStop(0.5, PALETTE.steel);
      grad.addColorStop(1, PALETTE.steelDark);
      ctx.fillStyle = grad;
      roundRect(ctx, -body.w / 2, -body.h / 2, body.w, body.h, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(40, 48, 60, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (body.label === 'beam') drawBeam(body, strain);
    else if (body.label === 'crate') drawCrate(body);
    else if (body.label === 'ball') drawBall(body);
    else if (body.label === 'wheel') drawWheel(body);
    else {
      ctx.save();
      ctx.translate(body.x, body.y);
      ctx.rotate(body.angle);
      ctx.fillStyle = body.color;
      if (body.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, body.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-body.w / 2, -body.h / 2, body.w, body.h);
      }
      ctx.restore();
    }
    if (body.pinned && body.baseInvM > 0) {
      ctx.fillStyle = '#f2f4f7';
      ctx.beginPath();
      ctx.arc(body.x, body.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#20242e';
      ctx.beginPath();
      ctx.arc(body.x, body.y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRope(c) {
    const pa = bodyPoint(c.a, c.la.x, c.la.y);
    const pb = bodyPoint(c.b, c.lb.x, c.lb.y);
    const mx = (pa.x + pb.x) / 2;
    const my = (pa.y + pb.y) / 2 + Math.min(26, Math.hypot(pb.x - pa.x, pb.y - pa.y) * 0.12);
    ctx.strokeStyle = PALETTE.rope;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.quadraticCurveTo(mx, my, pb.x, pb.y);
    ctx.stroke();
    ctx.fillStyle = '#8a6b46';
    ctx.beginPath();
    ctx.arc(pa.x, pa.y, 3.5, 0, Math.PI * 2);
    ctx.arc(pb.x, pb.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawDecor(state) {
    // Junkyard props on the cliffs, for the challenges with a flat yard. Pure decoration:
    // no physics, no interaction, just a yard that looks lived in.
    if (state.challenge.id !== 'gap' && state.challenge.id !== 'yard') return;
    // A pile of old tyres on the left cliff, clear of the ball's roll path.
    const tyres = [[150, 606, 22], [196, 606, 22], [173, 568, 22]];
    for (const [x, y, r] of tyres) {
      ctx.fillStyle = '#24282f';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a3f47';
      ctx.beginPath();
      ctx.arc(x, y, r - 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#20242e';
      ctx.beginPath();
      ctx.arc(x, y, r - 13, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFlag(x, y) {
    ctx.strokeStyle = '#20242e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 84);
    ctx.stroke();
    ctx.fillStyle = PALETTE.flag;
    ctx.beginPath();
    ctx.moveTo(x, y - 84);
    ctx.lineTo(x + 44, y - 72);
    ctx.lineTo(x, y - 58);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#20242e';
    ctx.beginPath();
    ctx.arc(x, y - 86, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBell(x, y, rung) {
    ctx.fillStyle = '#f2c94c';
    ctx.beginPath();
    ctx.moveTo(x - 22, y);
    ctx.quadraticCurveTo(x - 22, y - 34, x, y - 38);
    ctx.quadraticCurveTo(x + 22, y - 34, x + 22, y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#9a7a1e';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#20242e';
    ctx.beginPath();
    ctx.arc(x, y + 4, 4, 0, Math.PI * 2);
    ctx.fill();
    if (rung) {
      ctx.strokeStyle = 'rgba(255, 217, 77, 0.9)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i += 1) {
        const r = 30 + i * 12;
        ctx.beginPath();
        ctx.arc(x, y - 18, r, -0.6, 0.6);
        ctx.stroke();
      }
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const f of state.floaters) {
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawGhost(state) {
    const ghost = state.ghost;
    if (!ghost) return;
    if (ghost.kind === 'beam') {
      const len = Math.hypot(ghost.x - ghost.x0, ghost.y - ghost.y0);
      const ang = Math.atan2(ghost.y - ghost.y0, ghost.x - ghost.x0);
      ctx.save();
      ctx.translate((ghost.x0 + ghost.x) / 2, (ghost.y0 + ghost.y) / 2);
      ctx.rotate(ang);
      ctx.fillStyle = ghost.ok ? 'rgba(55, 201, 120, 0.45)' : 'rgba(229, 83, 75, 0.45)';
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = ghost.ok ? '#37c978' : '#e5534b';
      ctx.lineWidth = 2;
      roundRect(ctx, -Math.min(len, 340) / 2, -7, Math.min(len, 340), 14, 4);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else if (ghost.kind === 'rope') {
      ctx.strokeStyle = ghost.ok ? '#37c978' : '#e5534b';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(ghost.x0, ghost.y0);
      ctx.lineTo(ghost.x, ghost.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (ghost.kind === 'grab') return;
  }

  function drawToolIcon(name, x, y, size, selected) {
    const s = size;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = selected ? '#f2f4f7' : '#c8cdd6';
    ctx.fillStyle = selected ? '#f2f4f7' : '#c8cdd6';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    if (name === 'beam') {
      ctx.rotate(-0.5);
      ctx.fillRect(-s / 2, -4, s, 8);
    } else if (name === 'box') {
      ctx.strokeRect(-s / 2 + 3, -s / 2 + 3, s - 6, s - 6);
      ctx.beginPath();
      ctx.moveTo(-s / 2 + 3, -s / 2 + 3);
      ctx.lineTo(s / 2 - 3, s / 2 - 3);
      ctx.moveTo(s / 2 - 3, -s / 2 + 3);
      ctx.lineTo(-s / 2 + 3, s / 2 - 3);
      ctx.stroke();
    } else if (name === 'ball') {
      ctx.beginPath();
      ctx.arc(0, 0, s / 2 - 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (name === 'wheel') {
      ctx.beginPath();
      ctx.arc(0, 0, s / 2 - 3, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 3; i += 1) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * (s / 2 - 4), Math.sin(a) * (s / 2 - 4));
        ctx.stroke();
      }
    } else if (name === 'rope') {
      ctx.beginPath();
      ctx.moveTo(-s / 2 + 2, -s / 4);
      ctx.quadraticCurveTo(0, s / 2, s / 2 - 2, -s / 4);
      ctx.stroke();
    } else if (name === 'pin') {
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.stroke();
    } else if (name === 'bomb') {
      ctx.beginPath();
      ctx.arc(0, 3, s / 2 - 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(4, -6);
      ctx.quadraticCurveTo(10, -14, 14, -10);
      ctx.stroke();
      ctx.fillStyle = '#ffb02e';
      ctx.beginPath();
      ctx.arc(14, -10, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (name === 'grab') {
      ctx.beginPath();
      ctx.moveTo(-2, 10);
      ctx.lineTo(-2, -4);
      ctx.arc(-2, -8, 4, Math.PI, 0);
      ctx.lineTo(2, 2);
      ctx.arc(6, -4, 4, Math.PI, 0);
      ctx.lineTo(10, 6);
      ctx.stroke();
    } else if (name === 'erase') {
      ctx.rotate(-0.6);
      ctx.fillRect(-s / 2 + 4, -6, s - 8, 12);
      ctx.fillStyle = '#e5534b';
      ctx.fillRect(s / 2 - 10, -6, 6, 12);
    }
    ctx.restore();
  }

  function drawToolbar(state) {
    const y = FIELD.toolbarY;
    ctx.fillStyle = 'rgba(32, 36, 46, 0.96)';
    ctx.fillRect(0, y, FIELD.width, FIELD.height - y);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, y, FIELD.width, 2);
    const slotW = 62;
    const gap = 8;
    const totalW = TOOL_ORDER.length * slotW + (TOOL_ORDER.length - 1) * gap;
    let x = (FIELD.width - totalW) / 2;
    TOOL_ORDER.forEach((name) => {
      const selected = TOOL[name] === state.tool;
      ctx.fillStyle = selected ? '#3d4457' : '#2a2f3c';
      roundRect(ctx, x, y + 8, slotW, 52, 8);
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = PALETTE.accent;
        ctx.lineWidth = 2;
        roundRect(ctx, x, y + 8, slotW, 52, 8);
        ctx.stroke();
      }
      drawToolIcon(name, x + slotW / 2, y + 28, 26, selected);
      ctx.fillStyle = selected ? '#f2f4f7' : '#9aa3b2';
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${TOOL_NAME[name]} ${TOOL_KEY[name]}`, x + slotW / 2, y + 54);
      x += slotW + gap;
    });
    // Right-hand readout: scrap, bombs, gravity.
    ctx.textAlign = 'right';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = '#f2f4f7';
    const parts = state.bodies.filter((b) => !b.dead && b.baseInvM > 0).length;
    ctx.fillText(`Scrap ${state.scrap}   Parts ${parts}`, FIELD.width - 16, y + 26);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#9aa3b2';
    const bombs = state.challenge.id === 'yard' ? 'Bombs ∞' : `Bombs ${state.bombsLeft}`;
    ctx.fillText(`${bombs}   ${GRAVITY_LABEL[state.gravityName]} (G)`, FIELD.width - 16, y + 48);
    ctx.textAlign = 'left';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#9aa3b2';
    ctx.fillText(state.mode === MODE_BUILD ? 'BUILD — place parts, Space to run' : 'PLAYING — Space to pause, R to reset', 16, y + 26);
    ctx.fillText('W drive wheels · M mute · H help', 16, y + 48);
  }

  function drawTopBar(state, view) {
    ctx.fillStyle = 'rgba(32, 36, 46, 0.92)';
    ctx.fillRect(0, 0, FIELD.width, 52);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('WRECKYARD', 16, 34);
    ctx.fillStyle = '#9aa3b2';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('beam · ball · boom physics sandbox', 172, 33);
    const ch = state.challenge;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2f4f7';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`${ch.name} — ${ch.tag}`, FIELD.width / 2, 22);
    ctx.fillStyle = '#c8cdd6';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(ch.objective, FIELD.width / 2, 42);
    ctx.textAlign = 'right';
    if (state.won) {
      ctx.fillStyle = PALETTE.star;
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText('★'.repeat(state.stars) + '☆'.repeat(3 - state.stars), FIELD.width - 16, 34);
    } else if (view.best > 0) {
      ctx.fillStyle = PALETTE.star;
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(`Best ${'★'.repeat(view.best)}`, FIELD.width - 16, 34);
    }
    ctx.textAlign = 'left';
  }

  function drawWinBanner(state) {
    ctx.fillStyle = 'rgba(20, 22, 28, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.toolbarY);
    ctx.fillStyle = '#20242e';
    roundRect(ctx, 390, 190, 500, 220, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 3;
    roundRect(ctx, 390, 190, 500, 220, 16);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.star;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText('CHALLENGE COMPLETE!', 640, 250);
    ctx.font = '28px system-ui, sans-serif';
    ctx.fillText('★'.repeat(state.stars) + '☆'.repeat(3 - state.stars), 640, 300);
    ctx.fillStyle = '#f2f4f7';
    ctx.font = '16px system-ui, sans-serif';
    const spent = state.challenge.budget - state.scrap;
    const line = state.challenge.id === 'tower'
      ? `Tower down with ${(state.challenge.bombs ?? 0) - state.bombsLeft} bomb${(state.challenge.bombs ?? 0) - state.bombsLeft === 1 ? '' : 's'}.`
      : state.challenge.id === 'ramp'
        ? `Bell rung in ${state.playTime.toFixed(1)} seconds.`
        : `Ball across the canyon — ${spent} scrap spent.`;
    ctx.fillText(line, 640, 336);
    ctx.fillStyle = '#9aa3b2';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('R to rebuild · 1–4 to pick another challenge · H for help', 640, 372);
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(20, 22, 28, 0.5)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.toolbarY);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2f4f7';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('PAUSED', 640, 320);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#c8cdd6';
    ctx.fillText('Space or P to keep playing', 640, 352);
    ctx.textAlign = 'left';
  }

  function drawHelp() {
    ctx.fillStyle = 'rgba(20, 22, 28, 0.82)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2f4f7';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('HOW TO PLAY WRECKYARD', 640, 110);
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillStyle = '#c8cdd6';
    const lines = [
      'Build with the mouse, then press Space and watch the physics run.',
      '1 Beam — drag to span a gap; beams weld where they touch other parts.',
      '2 Crate · 3 Ball · 4 Wheel — click to drop one. 5 Rope — drag between two parts.',
      '6 Pin — click a part to bolt it to the world (click again to free it).',
      '7 Bomb — click to detonate. 8 Grab — drag parts around while it runs.',
      '9 Erase — click a part to remove it and get its scrap back.',
      'W holds the wheel motors · G cycles Moon / Earth / Jupiter gravity · R resets.',
      'Beams glow red as their welds strain — too much load and they SNAP.',
      'Three challenges, three stars each: Gap Runner, Crate Avalanche, Ramp Racer.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, 640, 160 + i * 34));
    ctx.fillStyle = '#9aa3b2';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('H or Esc to close this panel', 640, 160 + lines.length * 34 + 16);
    ctx.textAlign = 'left';
  }

  function drawTitle(view) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#20242e';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText('WRECKYARD', 640, 240);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('BEAM · BALL · BOOM', 640, 288);
    ctx.fillStyle = '#f2f4f7';
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText('A junkyard physics sandbox. Build it, run it, break it, rebuild it better.', 640, 340);
    ctx.fillStyle = '#20242e';
    roundRect(ctx, 490, 380, 300, 56, 12);
    ctx.fill();
    ctx.fillStyle = '#f2f4f7';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Click or press Enter to play', 640, 415);
    ctx.fillStyle = 'rgba(32, 36, 46, 0.75)';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Mouse builds · Space runs the physics · 1–9 switch tools · H help', 640, 480);
    ctx.textAlign = 'left';
  }

  function drawSelect(view) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#20242e';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('PICK A CHALLENGE', 640, 120);
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillStyle = '#4a5160';
    ctx.fillText('Or press 4 for the Open Yard and just build.', 640, 150);
    const cards = [
      { n: '1', title: 'Gap Runner', tag: 'Bridge the 320px canyon', detail: 'Get the steel ball to the green flag.' },
      { n: '2', title: 'Crate Avalanche', tag: 'Topple the 9-crate tower', detail: 'Three bombs. No scrap. All crates down.' },
      { n: '3', title: 'Ramp Racer', tag: 'Build a cart, ring the bell', detail: 'Wheels, beams and gravity. Hold W to drive.' },
      { n: '4', title: 'Open Yard', tag: 'Free play, 200 scrap', detail: 'No objective. Build, break, launch.' },
    ];
    cards.forEach((card, i) => {
      const x = 80 + i * 290;
      const y = 190;
      const selected = view.selected === i;
      ctx.fillStyle = selected ? '#ffffff' : 'rgba(255, 255, 255, 0.88)';
      roundRect(ctx, x, y, 260, 260, 14);
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = PALETTE.accent;
        ctx.lineWidth = 4;
        roundRect(ctx, x, y, 260, 260, 14);
        ctx.stroke();
      }
      ctx.fillStyle = '#20242e';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText(`Press ${card.n}`, x + 130, y + 34);
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText(card.title, x + 130, y + 76);
      ctx.fillStyle = '#4a5160';
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(card.tag, x + 130, y + 108);
      ctx.fillText(card.detail, x + 130, y + 138);
      ctx.fillStyle = PALETTE.star;
      ctx.font = '26px system-ui, sans-serif';
      const best = view.bests[i] ?? 0;
      ctx.fillText('★'.repeat(best) + '☆'.repeat(3 - best), x + 130, y + 200);
    });
    ctx.fillStyle = 'rgba(32, 36, 46, 0.75)';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Click a card or press 1–4 · Esc back to the title', 640, 500);
    ctx.textAlign = 'left';
  }

  function draw(state, view) {
    fit();
    const t = view.time ?? 0;
    ctx.save();
    if (state.shake > 0.5) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }
    drawSky(t);
    if (view.screen === SCREEN_TITLE) {
      drawGround();
      drawTitle(view);
    } else if (view.screen === SCREEN_SELECT) {
      drawGround();
      drawSelect(view);
    } else {
      drawGround();
      drawDecor(state);
      if (state.challenge.id === 'gap' && state.challengeState.flag) {
        drawFlag(state.challengeState.flag.x, state.challengeState.flag.y);
      }
      if (state.challenge.id === 'ramp' && state.challengeState.bell) {
        drawBell(state.challengeState.bell.x, state.challengeState.bell.y, !!state.challengeState.rung);
      }
      // Strain per beam, from the welds that hold it.
      const strainOf = new Map();
      for (const c of state.constraints) {
        if (c.kind !== 'weld') continue;
        for (const body of [c.a, c.b]) {
          if (body.label === 'beam') strainOf.set(body, Math.max(strainOf.get(body) ?? 0, c.strain));
        }
      }
      for (const c of state.constraints) {
        if (c.kind === 'rope' && !c.broken) drawRope(c);
      }
      for (const body of state.bodies) {
        if (!body.dead) drawBody(body, strainOf.get(body) ?? 0);
      }
      drawGhost(state);
      if (state.drag && state.drag.kind === 'grab') {
        ctx.strokeStyle = 'rgba(242, 244, 247, 0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(state.drag.body.x, state.drag.body.y);
        ctx.lineTo(state.drag.x, state.drag.y);
        ctx.stroke();
      }
      drawParticles(state);
      drawTopBar(state, view);
      drawToolbar(state);
      if (state.won) drawWinBanner(state);
      else if (view.paused) drawPaused();
      if (view.help) drawHelp();
    }
    ctx.restore();
  }

  return { draw, fit };
}
