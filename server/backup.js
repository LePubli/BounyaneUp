'use strict';
// Sauvegardes au format .tar.gz, écrites sans dépendance.
// - Copie automatique : une par jour dans <DATA_DIR>/backups (7 gardées) avec cours, transcriptions, texte des notes, réglages et questions.
// - Téléchargement complet : la même chose, plus les fichiers de notes importés et, au choix, les enregistrements audio.
// Les mots de passe, la connexion Claude et les clés des autres IA (ai.json) n'y figurent jamais. Restauration : voir README.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

const KEEP = 7, NAME = /^cours-studio-\d{4}-\d{2}-\d{2}\.tar\.gz$/;

function header(name, size, mtime) {
  const b = Buffer.alloc(512);
  if (Buffer.byteLength(name) > 100) throw new Error('Nom de fichier trop long : ' + name);
  b.write(name, 0); b.write('0000644\0', 100); b.write('0000000\0', 108); b.write('0000000\0', 116);
  // au-delà de 8 Gio, la taille ne tient plus en octal : forme binaire reconnue par GNU tar et bsdtar
  if (size < 8 ** 11) b.write(size.toString(8).padStart(11, '0') + '\0', 124); else { b[124] = 0x80; b.writeBigUInt64BE(BigInt(size), 128); }
  b.write(Math.floor(mtime / 1000).toString(8).padStart(11, '0') + '\0', 136);
  b.write('        ', 148); b.write('0', 156); b.write('ustar\0' + '00', 257);
  let sum = 0; for (const x of b) sum += x;
  b.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
  return b;
}

module.exports = function createBackup({ dataDir }) {
  const DIR = path.join(dataDir, 'backups');
  fs.mkdirSync(DIR, { recursive: true });
  let error = '', working = false;

  function walk(rel) {
    const full = path.join(dataDir, rel); let st;
    try { st = fs.statSync(full); } catch { return []; }
    if (st.isDirectory()) return fs.readdirSync(full).flatMap(f => walk(rel + '/' + f));
    return st.isFile() && !rel.endsWith('.tmp') ? [rel] : [];
  }
  async function* tar(roots) {
    for (const rel of roots.flatMap(walk)) {
      let fh; try { fh = await fs.promises.open(path.join(dataDir, rel)); } catch (e) { if (e.code === 'ENOENT') continue; throw e; }
      try {
        const st = await fh.stat(); yield header(rel, st.size, st.mtimeMs);
        // un enregistrement en cours peut grandir pendant la copie : on s'arrête à la taille annoncée
        if (st.size) for await (const chunk of fh.createReadStream({ start: 0, end: st.size - 1, autoClose: false })) yield chunk;
        if (st.size % 512) yield Buffer.alloc(512 - st.size % 512);
      } finally { await fh.close(); }
    }
    yield Buffer.alloc(1024);
  }
  const DATA = ['meta.json', 'asks.json', 'courses', 'members'];   // « members » : progression des élèves, sans leurs comptes (members.json)
  const list = () => fs.readdirSync(DIR).filter(f => NAME.test(f)).sort().reverse().map(name => { const st = fs.statSync(path.join(DIR, name)); return { name, size: st.size, at: st.mtimeMs }; });
  const today = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `cours-studio-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}.tar.gz`; };

  /** Crée la copie du jour si elle manque, puis retire les plus anciennes. */
  async function daily() {
    const file = path.join(DIR, today()), tmp = file + '.tmp';
    if (working || fs.existsSync(file)) return;
    working = true;
    try {
      await pipeline(Readable.from(tar(DATA)), zlib.createGzip(), fs.createWriteStream(tmp));
      fs.renameSync(tmp, file); error = '';
      for (const old of list().slice(KEEP)) fs.rmSync(path.join(DIR, old.name));
    } catch (e) {
      fs.rmSync(tmp, { force: true });
      error = e.code === 'ENOSPC' ? 'Le disque du serveur est plein.' : e.message; console.error('Sauvegarde échouée :', error);
    }
    working = false;
  }
  daily(); setInterval(daily, 3600e3).unref();

  const attach = (res, name, extra = {}) => res.writeHead(200, { 'Content-Type': 'application/gzip', 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="${name}"`, ...extra });
  /** GET /api/backups : liste ; /api/backups/full[?audio=1] : archive complète ; /api/backups/<nom> : copie automatique. */
  async function handle(res, name, withAudio, send) {
    if (!name) return send(res, 200, { list: list(), error });
    if (name === 'full') {
      attach(res, today().replace('.tar.gz', withAudio ? '-complet-audio.tar.gz' : '-complet.tar.gz'));
      return pipeline(Readable.from(tar([...DATA, 'notes', ...(withAudio ? ['audio'] : [])])), zlib.createGzip({ level: 1 }), res).catch(e => { if (e.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error('Téléchargement interrompu :', e.message); });
    }
    const it = list().find(x => x.name === name); if (!it) return send(res, 404, { error: 'Sauvegarde introuvable' });
    attach(res, name, { 'Content-Length': it.size });
    return pipeline(fs.createReadStream(path.join(DIR, name)), res).catch(() => {});
  }
  return { handle };
};
