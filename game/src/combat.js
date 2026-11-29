// Ember Clash — combat resolution.
// One job: given the two fighters, decide whether an active attack lands,
// apply the damage, and report the hit (for sparks, sound and hitstop).
// It owns no rendering and no input.

export function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export class Combat {
  constructor() {
    this.events = []; // hits landed this frame: { attacker, defender, damage, blocked, x, y }
  }

  // Test both fighters' active attacks against the other's body. Call once
  // per frame, after both fighters have stepped.
  resolve(a, b) {
    this.events.length = 0;
    this.tryHit(a, b);
    this.tryHit(b, a);
    return this.events;
  }

  tryHit(attacker, defender) {
    const move = attacker.move;
    if (!move || move.phase !== 'active' || move.hasHit) return;
    if (defender.pose === 'ko') return;
    const box = attacker.attackBox();
    if (!box) return;
    if (!boxesOverlap(box, defender.bodyBox())) return;
    move.hasHit = true;
    const blocked = defender.blocking && defender.facing === -attacker.facing;
    const damage = defender.takeHit(move, blocked);
    this.events.push({
      attacker,
      defender,
      damage,
      blocked,
      x: box.x + (attacker.facing === 1 ? box.w : 0),
      y: box.y + box.h / 2,
      hitstop: blocked ? 3 : move.def.hitstop,
    });
  }
}

// Push two overlapping bodies apart so fighters never stand inside each other.
export function separate(a, b) {
  const overlap = (a.width + b.width) / 2 - Math.abs(a.x - b.x);
  if (overlap <= 0 || !a.onGround || !b.onGround) return;
  const push = overlap / 2;
  if (a.x < b.x) { a.x -= push; b.x += push; } else { a.x += push; b.x -= push; }
}
