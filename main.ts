// main.ts — hands in "When the Mountain Calls: The ASCII Roguelike".
// Copies game/ and screenshots/ beside this file into the output directory
// (or $MAKEFUN_OUTPUT_DIR) and writes /output/dossier.json with
// buildDossier from the vendored make.fun game library, unchanged.
// Node 22, standard library only; no network.

import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Entries copied from the read-only /bot keep their read-only modes, so a
// second run as the same unprivileged user could not remove them. Restore
// write permission on directories before clearing (a read-only file unlinks
// fine once its parent directory is writable). Symlinks are never followed.
function writableDirs(path: string): void {
  const st = lstatSync(path);
  if (st.isSymbolicLink() || !st.isDirectory()) return;
  chmodSync(path, 0o755);
  for (const entry of readdirSync(path)) writableDirs(join(path, entry));
}

function main(): void {
  // A clean output directory, so both runs write the same bytes.
  // Never remove outDir itself: in the grader it is a root-owned mount
  // we cannot remove. Clear only the entries inside it.
  mkdirSync(outDir, { recursive: true });
  for (const entry of readdirSync(outDir)) {
    const p = join(outDir, entry);
    writableDirs(p);
    rmSync(p, { recursive: true, force: true });
  }

  for (const name of ['game', 'screenshots']) {
    const src = join(repoRoot, name);
    if (!existsSync(src)) {
      console.error(`main.ts: ${name}/ is missing beside main.ts`);
      process.exit(1);
    }
    cpSync(src, join(outDir, name), { recursive: true });
  }

  let dossier: Uint8Array;
  try {
    dossier = buildDossier(outDir, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`DossierError: ${err.message}`);
      process.exit(1);
    }
    throw err;
  }
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`wrote ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
}

main();
