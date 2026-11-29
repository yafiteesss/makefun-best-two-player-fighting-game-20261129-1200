// Ember Clash — match flow and the game loop.
// One job: own the match state (title / fight / round end / match over),
// run the 60 fps loop, and wire input + combat + sound + rendering
// together. It holds no drawing and no hit math itself.

import { ARENA, FIGHTERS } from './config.js';
import { Fighter, POSE } from './fighter.js';
import { Combat, separate } from './combat.js';
import { Sound } from './audio.js';
import { Renderer } from './render.js';
import { input } from './input.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const sound = new Sound();
const combat = new Combat();

const match = {
  p1: new Fighter(FIGHTERS.kestrel, 420, 1),
  p2: new Fighter(FIGHTERS.bram, 860, -1),
  screen: 'title', // title | fight | over
  round: 1,
  timeLeft: ARENA.roundTimeSec,
  framesLeft: ARENA.roundTimeSec * 60,
  banner: null,
  bannerFrames: 0,
  winner: null,
  hitstop: 0,
  time: 0,
  mouse: input.mouse(),
  roundEnding: false,
  roundEndFrames: 0,
};

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  applyShot(match, shot);
  if (shot === 'play') {
    // A frozen spark where the punch meets the guard, for the screenshot.
    renderer.burst(644, 508, '#ffe9a8', 26, 7);
    renderer.burst(644, 508, '#ff7a3c', 14, 5);
    renderer.burst(644, 508, '#ffffff', 8, 4);
  }
}

function startRound() {
  match.p1.reset(420, 1);
  match.p2.reset(860, -1);
  match.framesLeft = ARENA.roundTimeSec * 60;
  match.timeLeft = ARENA.roundTimeSec;
  match.roundEnding = false;
  match.roundEndFrames = 0;
  match.banner = { text: `ROUND ${match.round}`, sub: '', color: '#fff' };
  match.bannerFrames = 50;
  sound.bell();
}

function startMatch() {
  match.p1.roundsWon = 0;
  match.p2.roundsWon = 0;
  match.round = 1;
  match.winner = null;
  match.screen = 'fight';
  startRound();
}

function endRound(winner, reason) {
  if (match.roundEnding) return;
  match.roundEnding = true;
  match.roundEndFrames = 0;
  winner.roundsWon += 1;
  winner.pose = POSE.WIN;
  winner.poseTime = 0;
  const loser = winner === match.p1 ? match.p2 : match.p1;
  if (reason === 'ko') {
    match.banner = { text: 'K.O.!', sub: `${winner.name} takes round ${match.round}`, color: '#ffd23c' };
    sound.ko();
    renderer.flash = 10;
    renderer.addShake(10);
  } else {
    match.banner = { text: 'TIME UP', sub: `${winner.name} takes round ${match.round}`, color: '#fff' };
    sound.bell();
  }
  if (loser.hp > 0) { loser.pose = POSE.IDLE; loser.poseTime = 0; }
}

function endMatch(winner) {
  match.winner = winner;
  match.screen = 'over';
  match.banner = null;
}

function stepFight() {
  // Countdown.
  if (!match.roundEnding) {
    match.framesLeft -= 1;
    match.timeLeft = match.framesLeft / 60;
  }

  // Hitstop freezes the fighters for a few frames after a clean hit.
  if (match.hitstop > 0) {
    match.hitstop -= 1;
    return;
  }

  const i1 = input.p1();
  const i2 = input.p2();
  if (i1.jump && match.p1.onGround && !match.p1.busy) sound.jump();
  if (i2.jump && match.p2.onGround && !match.p2.busy) sound.jump();
  if (i1.punch || i1.kick) sound.swing();
  if (i2.punch || i2.kick) sound.swing();

  match.p1.step(i1, match.p2);
  match.p2.step(i2, match.p1);
  separate(match.p1, match.p2);

  for (const ev of combat.resolve(match.p1, match.p2)) {
    match.hitstop = ev.hitstop;
    if (ev.blocked) {
      sound.block();
      renderer.burst(ev.x, ev.y, '#bfe9ff', 8, 4);
      renderer.addShake(3);
    } else {
      sound.hit();
      renderer.burst(ev.x, ev.y, '#ffe9a8', 16, 6);
      renderer.burst(ev.x, ev.y, '#ff7a3c', 8, 4);
      renderer.addShake(6);
    }
    if (ev.defender.hp <= 0) endRound(ev.attacker, 'ko');
  }

  // Timeout: the healthier fighter takes the round; a tie replays it.
  if (match.framesLeft <= 0 && !match.roundEnding) {
    if (match.p1.hp === match.p2.hp) {
      match.framesLeft = ARENA.roundTimeSec * 60;
      match.banner = { text: 'DRAW', sub: 'Round replayed', color: '#fff' };
      match.bannerFrames = 50;
    } else {
      endRound(match.p1.hp > match.p2.hp ? match.p1 : match.p2, 'time');
    }
  }

  // After a round ends, pause, then advance: next round or match over.
  if (match.roundEnding) {
    match.roundEndFrames += 1;
    if (match.roundEndFrames > 110) {
      const winner = match.p1.roundsWon >= ARENA.roundsToWin ? match.p1
        : match.p2.roundsWon >= ARENA.roundsToWin ? match.p2 : null;
      if (winner) endMatch(winner);
      else { match.round += 1; startRound(); }
    }
  }
}

function stepTitle() {
  const m = input.mouse();
  const clickedStart = m.clicked && m.clickX >= 540 && m.clickX <= 740 && m.clickY >= 520 && m.clickY <= 584;
  if (clickedStart) { sound.ensure(); startMatch(); return; }
  if (pressedKey('Enter')) { sound.ensure(); startMatch(); }
}

function stepOver() {
  const m = input.mouse();
  const clicked = m.clicked && m.clickX >= 540 && m.clickX <= 740 && m.clickY >= 420 && m.clickY <= 484;
  if (clicked || pressedKey('Enter')) { sound.ensure(); startMatch(); }
}

// Edge-triggered Enter: read from the live key set via a one-frame flag.
let enterPressed = false;
window.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' && !e.repeat) enterPressed = true;
  if (e.code === 'KeyM' && !e.repeat) sound.toggleMute();
});
function pressedKey() {
  const v = enterPressed;
  enterPressed = false;
  return v;
}

function frame() {
  match.time += 1;
  if (match.bannerFrames > 0) {
    match.bannerFrames -= 1;
    if (match.bannerFrames === 0 && !match.roundEnding) match.banner = null;
  }
  // In a ?shot= scene the frame is frozen: particles stay exactly where the
  // scene put them, so the screenshot is reproducible.
  if (!shot) renderer.stepParticles();
  if (!shot) {
    if (match.screen === 'title') stepTitle();
    else if (match.screen === 'fight') stepFight();
    else if (match.screen === 'over') stepOver();
  }
  renderer.draw(match);
  input.endFrame();
  requestAnimationFrame(frame);
}

input.attach(canvas);
if (!shot) {
  // Idle demo behind the title: the two fighters stand on the rooftop.
  match.p1.reset(420, 1);
  match.p2.reset(860, -1);
}
requestAnimationFrame(frame);
