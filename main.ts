// Skyforge Bastion — hand-in program for the make.fun bounty
// best-card-game-20261218-0000 ("Make the best card game").
//
// The game itself is the static site in game/ (plain HTML/CSS/ES modules,
// no build step, no network): a three-lane card battler with a branching
// sky-campaign, 36 cards, 12 relics, draft/shop/rest/event islands and a
// boss finale. This program copies game/ and screenshots/ into the output
// directory and writes dossier.json — the summary the judge reads — with
// the vendored make.fun library.
//
// Grader-safety rules baked in (learned from earlier entries):
//   * only the CONTENTS of the output directory are cleaned, never the
//     directory itself (in the grader /output is a root-owned mount point;
//     removing it fails with EACCES);
//   * copied files are chmod'ed readable (0644 / 0755) so a grader running
//     as an unprivileged uid can read everything;
//   * the dossier is deterministic: two runs over the same tree produce
//     byte-identical output.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  chmodSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import {
  DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError,
  GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Clean only the contents of the output directory — never the directory
// itself, which may be a mount point owned by another user.
mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}

cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// Make every copied file world-readable and every directory traversable,
// whatever umask the build machine used.
function makeReadable(dir: string): void {
  chmodSync(dir, 0o755);
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) makeReadable(path);
    else chmodSync(path, 0o644);
  }
}
makeReadable(join(out, 'game'));
makeReadable(join(out, 'screenshots'));

// The scorer's caps: at most 4 screenshots of 256 KiB each, a bounded
// game tree, and a text budget that shapes the dossier bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  if (Buffer.byteLength(dossier) > DOSSIER_MAX_BYTES) {
    console.error(`dossier is ${Buffer.byteLength(dossier)} bytes, over the ${DOSSIER_MAX_BYTES} cap`);
    process.exitCode = 1;
  } else {
    writeFileSync(join(out, 'dossier.json'), dossier);
    chmodSync(join(out, 'dossier.json'), 0o644);
    console.log(
      `Skyforge Bastion handed in: game/ + screenshots/ copied to ${out}, ` +
      `dossier.json ${Buffer.byteLength(dossier)} bytes ` +
      `(caps: ${DOSSIER_MAX_IMAGES} images, index.html <= ${INDEX_HTML_MAX_BYTES}, ` +
      `paths <= ${GAME_PATH_MAX_BYTES}).`,
    );
  }
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; surface it verbatim so a
  // local run tells us exactly which cap or rule to fix before submit.
  console.error(`dossier refused: ${err.message}`);
  process.exitCode = 1;
}
