// Ember Clash — fighter state.
// One job: one fighter's body in the world. Holds position, velocity,
// health and the move state machine (idle / walk / jump / punch / kick /
// block / hit / ko); knows how to start a move and how to take a hit, but
// never decides who wins — that is combat.js's job.

import { ARENA } from './config.js';

export const POSE = {
  IDLE: 'idle',
  WALK: 'walk',
  JUMP: 'jump',
  PUNCH: 'punch',
  KICK: 'kick',
  BLOCK: 'block',
  HIT: 'hit',
  KO: 'ko',
  WIN: 'win',
};

export class Fighter {
  constructor(def, x, facing) {
    this.def = def;
    this.name = def.name;
    this.x = x; // centre of the fighter, in arena pixels
    this.y = ARENA.floorY; // feet on the floor
    this.vx = 0;
    this.vy = 0;
    this.facing = facing; // 1 faces right, -1 faces left
    this.hp = def.hp;
    this.maxHp = def.hp;
    this.pose = POSE.IDLE;
    this.poseTime = 0; // frames spent in the current pose
    this.move = null; // active attack: { kind, def, phase, hasHit }
    this.onGround = true;
    this.roundsWon = 0;
    this.walkCycle = 0;
  }

  get width() { return this.def.width; }
  get height() { return this.def.height; }

  get busy() {
    // Attacking, reeling or down: no new input is accepted.
    return this.pose === POSE.PUNCH || this.pose === POSE.KICK || this.pose === POSE.HIT || this.pose === POSE.KO;
  }

  get blocking() { return this.pose === POSE.BLOCK; }

  reset(x, facing) {
    this.x = x;
    this.y = ARENA.floorY;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.hp = this.maxHp;
    this.pose = POSE.IDLE;
    this.poseTime = 0;
    this.move = null;
    this.onGround = true;
  }

  startAttack(kind) {
    const def = this.def[kind];
    this.move = { kind, def, phase: 'startup', hasHit: false };
    this.pose = kind === 'punch' ? POSE.PUNCH : POSE.KICK;
    this.poseTime = 0;
  }

  takeHit(attack, blocked) {
    if (this.pose === POSE.KO) return 0;
    const damage = blocked ? 1 : attack.def.damage; // chip damage on block
    this.hp = Math.max(0, this.hp - damage);
    if (this.hp <= 0) {
      this.pose = POSE.KO;
      this.poseTime = 0;
      this.move = null;
      this.vx = attack.def.knockback * 1.6 * this.facing * -1;
      this.vy = -6;
      this.onGround = false;
      return damage;
    }
    if (blocked) {
      this.pose = POSE.BLOCK;
      this.poseTime = 0;
      this.vx = attack.def.knockback * 0.25 * this.facing * -1;
    } else {
      this.pose = POSE.HIT;
      this.poseTime = 0;
      this.move = null;
      this.vx = attack.def.knockback * this.facing * -1;
    }
    return damage;
  }

  // Advance one frame from an intent object ({ left, right, jump, block,
  // punch, kick }). Combat reads attacker.move / attackBox() separately.
  step(intent, foe) {
    this.poseTime += 1;

    // Face the opponent whenever free to act.
    if (!this.busy) this.facing = foe.x >= this.x ? 1 : -1;

    if (this.pose === POSE.KO) {
      this.applyPhysics();
      return;
    }

    if (this.pose === POSE.HIT) {
      if (this.poseTime >= 12) { this.pose = POSE.IDLE; this.poseTime = 0; }
      this.applyPhysics();
      return;
    }

    // Attack timeline: startup -> active -> recover -> idle.
    if (this.move) {
      const { def } = this.move;
      const t = this.poseTime;
      if (t < def.startup) this.move.phase = 'startup';
      else if (t < def.startup + def.active) this.move.phase = 'active';
      else if (t < def.startup + def.active + def.recover) this.move.phase = 'recover';
      else { this.move = null; this.pose = POSE.IDLE; this.poseTime = 0; }
      this.applyPhysics();
      return;
    }

    if (intent.punch) { this.startAttack('punch'); }
    else if (intent.kick) { this.startAttack('kick'); }
    else if (intent.block && this.onGround) { this.pose = POSE.BLOCK; this.poseTime = 0; }
    else if (intent.jump && this.onGround) {
      this.vy = this.def.jumpSpeed;
      this.onGround = false;
      this.pose = POSE.JUMP;
      this.poseTime = 0;
    } else if (intent.left || intent.right) {
      const dir = intent.left ? -1 : 1;
      this.vx = dir * this.def.walkSpeed;
      if (this.onGround) { this.pose = POSE.WALK; this.walkCycle += 1; }
    } else {
      this.vx = 0;
      if (this.onGround) this.pose = POSE.IDLE;
    }

    // Leaving block the moment the key is released.
    if (this.pose === POSE.BLOCK && !intent.block) { this.pose = POSE.IDLE; this.poseTime = 0; }

    this.applyPhysics();
  }

  applyPhysics() {
    this.vy += ARENA.gravity;
    this.x += this.vx;
    this.y += this.vy;
    // Floor.
    if (this.y >= ARENA.floorY) {
      this.y = ARENA.floorY;
      this.vy = 0;
      this.onGround = true;
      if (this.pose === POSE.JUMP) { this.pose = POSE.IDLE; this.poseTime = 0; }
    } else {
      this.onGround = false;
    }
    // Walls. Fighters may not leave the rooftop.
    const half = this.width / 2;
    if (this.x < ARENA.leftWall + half) this.x = ARENA.leftWall + half;
    if (this.x > ARENA.rightWall - half) this.x = ARENA.rightWall - half;
    // Friction on the ground when not walking.
    if (this.onGround && this.pose !== POSE.WALK) this.vx *= 0.6;
    if (Math.abs(this.vx) < 0.05) this.vx = 0;
  }

  // The attack's reach box, in world coordinates, while the move is active.
  // Offsets are measured from the feet, matching where the art draws the limb.
  attackBox() {
    if (!this.move || this.move.phase !== 'active') return null;
    const reach = this.move.def.range;
    const front = this.x + (this.facing * this.width) / 2;
    return {
      x: this.facing === 1 ? front : front - reach,
      y: this.y - (this.move.kind === 'kick' ? 56 : 122),
      w: reach,
      h: this.move.kind === 'kick' ? 30 : 26,
    };
  }

  // The body box a hit must land inside.
  bodyBox() {
    return { x: this.x - this.width / 2, y: this.y - this.height, w: this.width, h: this.height };
  }
}
