'use strict';
// Pages d'un PDF en images, pour les reproduire dans le livre du module. Utilise poppler (pdfinfo, pdftoppm), déjà dans l'image Docker.
const { execFile } = require('child_process');

const MAX_PAGES = 150, WIDTH = 1240;   // A4 à 150 points par pouce : net sur papier, sans alourdir le livre
const run = (cmd, args, opts) => new Promise(done => execFile(cmd, args, { timeout: 60000, ...opts }, (e, out) => done(e ? null : out)));

/** Nombre de pages à reproduire et nombre réel. { pages: 0, total: 0 } si le fichier ne se lit pas. */
async function count(file) {
  const total = +(/^Pages:\s+(\d+)/m.exec(await run('pdfinfo', [file]) || '') || [])[1] || 0;
  return { pages: Math.min(total, MAX_PAGES), total };
}
/** Une page en JPEG, ou null. */
async function render(file, n) {
  const out = n >= 1 && n <= MAX_PAGES ? await run('pdftoppm', ['-jpeg', '-jpegopt', 'quality=82', '-scale-to-x', String(WIDTH), '-scale-to-y', '-1', '-f', String(n), '-l', String(n), file], { encoding: 'buffer', maxBuffer: 32 * 1024 * 1024 }) : null;
  return out && out.length ? out : null;
}
module.exports = { count, render };
