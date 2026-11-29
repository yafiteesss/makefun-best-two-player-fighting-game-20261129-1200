// Ember Clash — deterministic screenshot scenes.
// One job: put the match into a fixed, readable state for each ?shot=
// value, so the screenshots are real renders of the game's own code and
// reproducible: start (title), play (mid-fight exchange), end (K.O.).
// Shot states are visual presets only; the live game never uses them.

export function applyShot(match, shot) {
  const { p1, p2 } = match;
  if (shot === 'start') {
    match.screen = 'title';
    p1.reset(420, 1);
    p2.reset(860, -1);
    match.banner = null;
    return;
  }
  if (shot === 'play') {
    match.screen = 'fight';
    match.banner = null;
    match.round = 1;
    match.timeLeft = 47;
    p1.reset(520, 1);
    p2.reset(700, -1);
    // Mid-exchange: Kestrel's punch is out, Bram is blocking, both hurt.
    p1.hp = 62;
    p2.hp = 71;
    p1.startAttack('punch');
    p1.poseTime = p1.def.punch.startup; // first active frame
    p1.move.phase = 'active';
    p2.pose = 'block';
    p2.poseTime = 6;
    return;
  }
  if (shot === 'end') {
    match.screen = 'fight';
    match.round = 3;
    match.timeLeft = 12;
    p1.reset(560, 1);
    p2.reset(760, -1);
    p1.hp = 24;
    p1.roundsWon = 1;
    p2.hp = 0;
    p2.roundsWon = 1;
    p2.pose = 'ko';
    p2.poseTime = 20;
    p2.y = 620;
    p1.pose = 'win';
    p1.poseTime = 20;
    match.banner = { text: 'K.O.!', sub: 'KESTREL takes round 3', color: '#ffd23c' };
    return;
  }
  if (shot === 'win') {
    match.screen = 'over';
    match.winner = p1;
    match.round = 3;
    match.timeLeft = 8;
    p1.hp = 31;
    p2.hp = 0;
    p1.roundsWon = 2;
    p2.roundsWon = 1;
    return;
  }
}
