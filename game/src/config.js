// Ember Clash — tuning and fighter definitions.
// One job: every number the game balances on lives here, so a balance
// change never touches the engine, the art or the input code.

export const ARENA = {
  width: 1280,
  height: 720,
  floorY: 620, // top edge of the rooftop floor
  leftWall: 70,
  rightWall: 1210,
  gravity: 0.9,
  roundTimeSec: 60,
  roundsToWin: 2,
};

export const FIGHTERS = {
  kestrel: {
    id: 'kestrel',
    name: 'KESTREL',
    title: 'The Gale Fist',
    color: '#2fd4c4', // teal
    dark: '#0e7d72',
    accent: '#ffe9a8',
    width: 76,
    height: 185,
    walkSpeed: 4.6,
    jumpSpeed: -16.5,
    hp: 100,
    punch: { damage: 6, range: 92, startup: 4, active: 4, recover: 9, knockback: 5, hitstop: 4 },
    kick: { damage: 11, range: 128, startup: 8, active: 5, recover: 15, knockback: 10, hitstop: 7 },
  },
  bram: {
    id: 'bram',
    name: 'BRAM',
    title: 'The Ember Anvil',
    color: '#ff7a3c', // ember orange
    dark: '#a83c10',
    accent: '#ffd23c',
    width: 92,
    height: 195,
    walkSpeed: 3.4,
    jumpSpeed: -15,
    hp: 100,
    punch: { damage: 8, range: 96, startup: 6, active: 4, recover: 12, knockback: 7, hitstop: 5 },
    kick: { damage: 13, range: 124, startup: 10, active: 5, recover: 18, knockback: 13, hitstop: 8 },
  },
};

// Keyboard map. P1 on the left hand, P2 on the right hand + arrows.
export const CONTROLS = {
  p1: { left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS', punch: 'KeyF', kick: 'KeyG' },
  p2: { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown', punch: 'Comma', kick: 'Period' },
};

export const STAGE = {
  skyTop: '#2b1d4e',
  skyMid: '#7a2d5e',
  skyLow: '#ff8a4c',
  sun: '#ffd23c',
  cityFar: '#3a2350',
  cityNear: '#241637',
  roof: '#4a2f3d',
  roofEdge: '#6b4256',
  floorLine: '#ffd23c',
};
