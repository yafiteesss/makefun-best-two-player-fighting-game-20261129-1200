// Ember Clash — all drawing.
// One job: paint one frame of the game on the canvas. It reads the match
// state and never changes it: stage, fighters, health bars, timer, round
// pips, banners, particles and screens.

import { ARENA, STAGE } from './config.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = []; // { x, y, vx, vy, life, maxLife, size, color }
    this.shake = 0;
    this.flash = 0; // white flash frames after a KO
  }

  addShake(amount) { this.shake = Math.max(this.shake, amount); }

  burst(x, y, color, n = 14, speed = 6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 2,
        life: 0, maxLife: 14 + Math.random() * 12,
        size: 3 + Math.random() * 6,
        color,
      });
    }
  }

  stepParticles() {
    for (const p of this.particles) {
      p.life += 1;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.35;
      p.vx *= 0.96;
    }
    this.particles = this.particles.filter((p) => p.life < p.maxLife);
    if (this.shake > 0) this.shake *= 0.85;
    if (this.shake < 0.3) this.shake = 0;
    if (this.flash > 0) this.flash -= 1;
  }

  draw(match) {
    const ctx = this.ctx;
    ctx.save();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    this.drawStage(ctx, match.time);
    for (const f of [match.p1, match.p2]) this.drawFighter(ctx, f, match.time);
    this.drawParticles(ctx);
    this.drawHud(ctx, match);
    if (match.banner) this.drawBanner(ctx, match.banner);
    if (match.screen === 'title') this.drawTitle(ctx, match);
    if (match.screen === 'over') this.drawMatchOver(ctx, match);
    ctx.restore();
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${(this.flash / 10) * 0.55})`;
      ctx.fillRect(0, 0, 1280, 720);
    }
  }

  drawStage(ctx, time) {
    // Dusk sky.
    const sky = ctx.createLinearGradient(0, 0, 0, ARENA.floorY);
    sky.addColorStop(0, STAGE.skyTop);
    sky.addColorStop(0.55, STAGE.skyMid);
    sky.addColorStop(1, STAGE.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1280, ARENA.floorY + 2);
    // Low sun.
    ctx.fillStyle = STAGE.sun;
    ctx.beginPath();
    ctx.arc(1060, 470, 64, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,210,60,0.25)';
    ctx.beginPath();
    ctx.arc(1060, 470, 92, 0, Math.PI * 2);
    ctx.fill();
    // Far city, then near city — simple silhouettes with lit windows.
    this.drawCity(ctx, 0, 500, 90, STAGE.cityFar, 0.5);
    this.drawCity(ctx, 40, 540, 130, STAGE.cityNear, 0.9);
    // Rooftop floor.
    ctx.fillStyle = STAGE.roof;
    ctx.fillRect(0, ARENA.floorY, 1280, 720 - ARENA.floorY);
    ctx.fillStyle = STAGE.roofEdge;
    ctx.fillRect(0, ARENA.floorY, 1280, 10);
    ctx.fillStyle = STAGE.floorLine;
    ctx.fillRect(0, ARENA.floorY + 10, 1280, 3);
    // A blinking rooftop beacon and drifting embers for life.
    const blink = (Math.sin(time / 24) + 1) / 2;
    ctx.fillStyle = `rgba(255,80,60,${0.4 + blink * 0.6})`;
    ctx.beginPath();
    ctx.arc(90, 560, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,180,90,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const ex = (i * 271 + time * 0.7) % 1280;
      const ey = ARENA.floorY - ((i * 97 + time * 1.3) % 320);
      ctx.beginPath();
      ctx.arc(ex, ey, 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawCity(ctx, offset, baseY, maxH, color, windows) {
    ctx.fillStyle = color;
    let x = -offset;
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    while (x < 1280) {
      const w = 60 + rnd() * 90;
      const h = 60 + rnd() * maxH;
      ctx.fillRect(x, baseY - h, w, h + 200);
      if (windows > 0) {
        ctx.fillStyle = 'rgba(255,210,90,0.75)';
        for (let wy = baseY - h + 14; wy < baseY - 16; wy += 26) {
          for (let wx = x + 10; wx < x + w - 12; wx += 22) {
            if (rnd() < windows * 0.28) ctx.fillRect(wx, wy, 8, 11);
          }
        }
        ctx.fillStyle = color;
      }
      x += w + 14 + rnd() * 30;
    }
  }

  drawFighter(ctx, f, time) {
    const d = f.def;
    const x = f.x;
    const feet = f.y;
    const dir = f.facing;
    const bob = f.pose === 'idle' ? Math.sin((time + (f.def.id === 'kestrel' ? 0 : 9)) / 14) * 2 : 0;
    ctx.save();
    ctx.translate(x, feet + bob * 0.2);
    ctx.scale(dir, 1);
    if (f.pose === 'ko') {
      // Lying flat on the rooftop, head pointing away from the winner.
      ctx.translate(0, -10);
      ctx.rotate(-Math.PI / 2 * 0.92);
      this.drawBody(ctx, d, 'ko', f);
      ctx.restore();
      this.drawShadow(ctx, x, feet, 0.5);
      return;
    }
    this.drawShadow(ctx, 0, 0, 1);
    this.drawBody(ctx, d, f.pose, f, time);
    // Attack limbs reach forward during the active window.
    if (f.move) {
      const ext = f.move.phase === 'active' ? 1 : f.move.phase === 'startup' ? 0.4 : 0.6;
      if (f.move.kind === 'punch') {
        const reach = d.punch.range * ext;
        ctx.fillStyle = d.color;
        rr(ctx, 8, -118, reach, 16, 8);
        ctx.fill();
        ctx.fillStyle = d.accent;
        ctx.beginPath();
        ctx.arc(reach + 8, -110, 11, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const reach = d.kick.range * ext;
        ctx.fillStyle = d.dark;
        rr(ctx, 6, -52, reach, 18, 9);
        ctx.fill();
        ctx.fillStyle = d.accent;
        ctx.beginPath();
        ctx.arc(reach + 6, -43, 12, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // One fighter's body, drawn facing right in local space. `pose` picks the
  // stance; `f` carries poseTime / walkCycle for the animation.
  drawBody(ctx, d, pose, f, time = 0) {
    const lean = pose === 'walk' ? Math.sin(f.walkCycle / 6) * 3 : 0;
    const crouch = pose === 'block' ? 10 : pose === 'hit' ? -6 : 0;
    const h = d.height;
    // Back leg, front leg.
    ctx.fillStyle = d.dark;
    const step = pose === 'walk' ? Math.sin(f.walkCycle / 5) * 14 : 0;
    rr(ctx, -16 + step * 0.4, -58 + crouch, 16, 58 - crouch, 6);
    ctx.fill();
    rr(ctx, 2 - step * 0.4, -58 + crouch, 16, 58 - crouch, 6);
    ctx.fill();
    // Torso — Kestrel lean and light, Bram broad and heavy.
    ctx.fillStyle = d.color;
    const torsoW = d.id === 'bram' ? 56 : 46;
    rr(ctx, -torsoW / 2, -h + 18 + crouch, torsoW, 66, 12);
    ctx.fill();
    // Chest stripe.
    ctx.fillStyle = d.accent;
    ctx.fillRect(-torsoW / 2 + 4, -h + 44 + crouch, torsoW - 8, 5);
    // Guard arms in front of the chest.
    ctx.fillStyle = d.dark;
    if (pose === 'block') {
      rr(ctx, 6, -h + 26 + crouch, 34, 14, 7);
      ctx.fill();
      rr(ctx, 10, -h + 42 + crouch, 30, 14, 7);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      rr(ctx, 34, -h + 18 + crouch, 8, 52, 4);
      ctx.fill();
    } else {
      const armSwing = pose === 'walk' ? Math.sin(f.walkCycle / 5) * 8 : Math.sin(time / 16) * 2;
      rr(ctx, 4, -h + 30 + crouch + armSwing, 30, 13, 6);
      ctx.fill();
      rr(ctx, -2, -h + 46 + crouch - armSwing, 28, 13, 6);
      ctx.fill();
    }
    // Head with a distinct silhouette per fighter.
    const hy = -h + 2 + crouch;
    ctx.fillStyle = d.id === 'kestrel' ? '#f2c89b' : '#e8b088';
    ctx.beginPath();
    ctx.arc(4, hy, 17, 0, Math.PI * 2);
    ctx.fill();
    if (d.id === 'kestrel') {
      // Headband + trailing scarf.
      ctx.fillStyle = d.accent;
      ctx.fillRect(-13, hy - 12, 34, 6);
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.moveTo(-12, hy - 8);
      ctx.quadraticCurveTo(-34 - lean, hy - 2 + Math.sin(time / 9) * 4, -26, hy + 10);
      ctx.lineTo(-12, hy + 2);
      ctx.closePath();
      ctx.fill();
    } else {
      // Horned helm crest.
      ctx.fillStyle = d.dark;
      ctx.beginPath();
      ctx.moveTo(-10, hy - 8);
      ctx.lineTo(-2, hy - 30);
      ctx.lineTo(6, hy - 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = d.accent;
      ctx.fillRect(-13, hy - 6, 34, 5);
    }
    // Eye — white with a dark pupil, always looking forward.
    ctx.fillStyle = '#fff';
    ctx.fillRect(10, hy - 4, 7, 5);
    ctx.fillStyle = '#1c1030';
    ctx.fillRect(14, hy - 3, 3, 3);
    // Hit flash: a white overlay while reeling.
    if (pose === 'hit') {
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#fff';
      rr(ctx, -torsoW / 2, -h + 18 + crouch, torsoW, 66, 12);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  drawShadow(ctx, x, feetY, alpha) {
    ctx.fillStyle = `rgba(0,0,0,${0.35 * alpha})`;
    ctx.beginPath();
    ctx.ellipse(x, feetY + 4, 44, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawParticles(ctx) {
    for (const p of this.particles) {
      ctx.globalAlpha = 1 - p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawHud(ctx, match) {
    const { p1, p2 } = match;
    // Health bars.
    this.drawHealthBar(ctx, 40, 36, 520, 26, p1.hp / p1.maxHp, p1.def.color, false);
    this.drawHealthBar(ctx, 1280 - 40 - 520, 36, 520, 26, p2.hp / p2.maxHp, p2.def.color, true);
    // Names + round pips.
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(p1.name, 44, 92);
    ctx.textAlign = 'right';
    ctx.fillText(p2.name, 1280 - 44, 92);
    this.drawPips(ctx, 44, 104, p1.roundsWon);
    this.drawPips(ctx, 1280 - 44, 104, p2.roundsWon, true);
    // Timer in the middle.
    ctx.fillStyle = '#1c1030';
    rr(ctx, 600, 24, 80, 64, 10);
    ctx.fill();
    ctx.strokeStyle = '#ffd23c';
    ctx.lineWidth = 3;
    rr(ctx, 600, 24, 80, 64, 10);
    ctx.stroke();
    ctx.fillStyle = '#ffd23c';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.max(0, Math.ceil(match.timeLeft))), 640, 72);
    // Round label under the timer.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`ROUND ${match.round}`, 640, 108);
    // Controls hint, small, at the bottom.
    if (match.screen === 'fight') {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '14px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('P1  A/D move · W jump · S block · F punch · G kick', 40, 700);
      ctx.textAlign = 'right';
      ctx.fillText('P2  ←/→ move · ↑ jump · ↓ block · , punch · . kick', 1240, 700);
    }
  }

  drawHealthBar(ctx, x, y, w, h, frac, color, flip) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, x - 3, y - 3, w + 6, h + 6, 8);
    ctx.fill();
    ctx.fillStyle = '#3a1030';
    rr(ctx, x, y, w, h, 6);
    ctx.fill();
    const fw = Math.max(0, w * frac);
    ctx.fillStyle = frac > 0.5 ? color : frac > 0.25 ? '#ffb13c' : '#ff4d4d';
    if (flip) { rr(ctx, x + w - fw, y, fw, h, 6); } else { rr(ctx, x, y, fw, h, 6); }
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x + 3, y + 3, Math.max(0, fw - 6), 5);
  }

  drawPips(ctx, x, y, won, right = false) {
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = i < won ? '#ffd23c' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(right ? x - i * 26 : x + i * 26, y, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawBanner(ctx, banner) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 92px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = banner.color || '#ffd23c';
    ctx.fillText(banner.text, 640, 330);
    if (banner.sub) {
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(banner.sub, 640, 380);
    }
    ctx.restore();
  }

  drawTitle(ctx, match) {
    ctx.fillStyle = 'rgba(20,8,40,0.55)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23c';
    ctx.font = 'bold 110px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 24;
    ctx.fillText('EMBER CLASH', 640, 260);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('KESTREL  vs  BRAM  —  two fighters, one rooftop', 640, 320);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('P1: A/D move · W jump · S block · F punch · G kick', 640, 400);
    ctx.fillText('P2: ←/→ move · ↑ jump · ↓ block · , punch · . kick', 640, 436);
    ctx.fillText('First to take 2 rounds wins. Best of 3.', 640, 472);
    // Start button.
    const hover = this.hoverButton(match, 540, 520, 200, 64);
    ctx.fillStyle = hover ? '#ffe9a8' : '#ffd23c';
    rr(ctx, 540, 520, 200, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#1c1030';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('FIGHT', 640, 563);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('or press Enter — click FIGHT to begin', 640, 620);
  }

  drawMatchOver(ctx, match) {
    ctx.fillStyle = 'rgba(20,8,40,0.6)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23c';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText(`${match.winner.name} WINS`, 640, 300);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText(`${match.winner.name} takes the rooftop ${match.p1.roundsWon} – ${match.p2.roundsWon}`, 640, 356);
    const hover = this.hoverButton(match, 540, 420, 200, 64);
    ctx.fillStyle = hover ? '#ffe9a8' : '#ffd23c';
    rr(ctx, 540, 420, 200, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#1c1030';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText('REMATCH', 640, 462);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('or press Enter — click REMATCH to play again', 640, 530);
  }

  // Is the mouse over the given button? The loop passes the mouse in via match.
  hoverButton(match, x, y, w, h) {
    const m = match.mouse;
    if (!m) return false;
    return m.x >= x && m.x <= x + w && m.y >= y && m.y <= y + h;
  }
}
