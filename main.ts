// Ember Clash — the hand-in program (Node 22, standard library only).
//
// The game is plain static files under game/ and its screenshots under
// screenshots/. This program copies both into /output and writes
// /output/dossier.json with the vendored make.fun library, exactly the
// summary the judge reads. Outside the grader, MAKEFUN_OUTPUT_DIR stands
// in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes
// the bytes; the others refuse an entry the scorer would refuse (more than
// 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB
// of game files, in all, or a path under game/ over 1000 bytes: game/ counts
// beside /output's own 1000-entry cap, its screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(
    join(out, 'dossier.json'),
    buildDossier(out, caps),
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path with
  // the cap it is over, and exit 1. The grader keeps a run's output from you,
  // so a local run (above) is where you read this before you submit.
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: this block is the same in every make.fun game and app kit's main.ts ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each, where buildDossier itself stops at the
 * first: a cap (`dossier cap:`) with the path over it and what was measured, a count or bytes, or another rule a file
 * breaks (`dossier:`). `root` is the directory the kit hands in, game or app. It reads only directory listings and
 * each screenshot's first 8 bytes.
 */
function refusalReport(dir: string, root: string, caps: DossierCaps, err: DossierError): string {
  const lines: string[] = [];
  if (err.message) lines.push(`dossier: ${err.message}`);
  try {
    const paths: string[] = [];
    const walk = (d: string): void => {
      for (const name of readdirSync(d)) {
        const p = join(d, name);
        if (lstatSync(p).isDirectory()) walk(p);
        else paths.push(p);
      }
    };
    walk(join(dir, root));
    for (const p of paths) {
      const fd = openSync(p, 'r');
      const head = Buffer.alloc(8);
      readSync(fd, head, 0, 8, 0);
      closeSync(fd);
      const rel = p.slice(dir.length + 1);
      if (Buffer.byteLength(rel, 'utf8') > GAME_PATH_MAX_BYTES) {
        lines.push(`dossier cap: ${rel} is over the path cap of ${GAME_PATH_MAX_BYTES} bytes`);
      }
      if (rel === 'game/index.html' && lstatSync(p).size > INDEX_HTML_MAX_BYTES) {
        lines.push(`dossier cap: game/index.html is over ${INDEX_HTML_MAX_BYTES} bytes`);
      }
    }
    const shots = existsSync(join(dir, 'screenshots')) ? readdirSync(join(dir, 'screenshots')) : [];
    if (shots.length > DOSSIER_MAX_IMAGES) {
      lines.push(`dossier cap: ${shots.length} screenshots, over the cap of ${DOSSIER_MAX_IMAGES}`);
    }
    for (const name of shots) {
      const p = join(dir, 'screenshots', name);
      if (lstatSync(p).size > caps.screenshots.max_bytes) {
        lines.push(`dossier cap: screenshots/${name} is over ${caps.screenshots.max_bytes} bytes`);
      }
    }
  } catch {
    // A second failure while reporting must not hide the first refusal.
  }
  if (lines.length === 0) lines.push(`dossier: ${err.message}`);
  return lines.join('\n');
}
