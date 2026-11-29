// Ember Clash — keyboard and mouse input.
// One job: turn raw DOM events into a per-frame, per-player intent object
// ({ left, right, jump, block, punch, kick } with edge-triggered presses).
// The engine never reads `event.code` itself.

import { CONTROLS } from './config.js';

const held = new Set();
const pressed = new Set(); // edge-triggered: consumed once per frame
const mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };

function readIntent(map) {
  return {
    left: held.has(map.left),
    right: held.has(map.right),
    jump: pressed.has(map.jump),
    block: held.has(map.block),
    punch: pressed.has(map.punch),
    kick: pressed.has(map.kick),
  };
}

export const input = {
  // Called once per animation frame by the loop, after the engine has read
  // this frame's intents. Clears the edge-triggered presses.
  endFrame() {
    pressed.clear();
    mouse.clicked = false;
  },

  p1() { return readIntent(CONTROLS.p1); },
  p2() { return readIntent(CONTROLS.p2); },

  // Mouse position in canvas pixels (canvas is 1280x720, scaled by CSS).
  mouse() { return mouse; },

  attach(canvas) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      held.add(e.code);
      pressed.add(e.code);
      // Keep the page from scrolling on arrows / space while fighting.
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => held.delete(e.code));
    window.addEventListener('blur', () => held.clear());
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = ((e.clientX - r.left) / r.width) * 1280;
      mouse.y = ((e.clientY - r.top) / r.height) * 720;
    });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      mouse.clickX = ((e.clientX - r.left) / r.width) * 1280;
      mouse.clickY = ((e.clientY - r.top) / r.height) * 720;
      mouse.clicked = true;
    });
  },
};
