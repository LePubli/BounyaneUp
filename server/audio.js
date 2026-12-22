'use strict';
// Enregistrements audio des cours : un fichier Ogg/Opus par enregistrement, reçu par morceaux pendant le cours.
//   <DATA_DIR>/audio/<cours>/<enregistrement>.ogg   le son
//   <DATA_DIR>/audio/<cours>/<enregistrement>.idx   une ligne « début fin position » par morceau, pour relire un extrait
// Aucun calcul sur le son ici : l'encodage et la transcription se font dans le navigateur.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ID = '[a-f0-9]{10}';
const ROUTE = new RegExp(`^/api/courses/([a-f0-9]{12})/audio(?:/(${ID})(?:/(slice))?)?$`);
const MAX_CHUNK = 4 * 1024 * 1024;       // un morceau
const MAX_FILE = 500 * 1024 * 1024;      // un enregistrement (plus de 30 h)
const MAX_SLICE = 10 * 60;               // un extrait, en secondes
const KINDS = ['tab', 'mic', 'import'];

module.exports = function createAudio({ dataDir, courses, persist, send, readBody, readRaw }) {
  const ROOT = path.join(dataDir, 'audio');
  const dirOf = c => path.join(ROOT, c.id);
  const fileOf = (c, r) => path.join(dirOf(c), r.id + '.ogg');
  const idxOf = (c, r) => path.join(dirOf(c), r.id + '.idx');
  const seconds = v => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : null; };

  function create(c, b) {
    c.recordings = c.recordings || [];
    // « base » place l'enregistrement dans le temps du cours : les repères restent uniques après une reprise.
    const base = c.recordings.reduce((m, r) => Math.max(m, Math.ceil(r.base + r.dur)), 0);
    const r = { id: crypto.randomBytes(5).toString('hex'), kind: KINDS.includes(b.kind) ? b.kind : 'mic', name: String(b.name || '').trim().slice(0, 120), created: Date.now(), last: Date.now(), base, dur: 0, size: 0, head: 0, tr: 0, done: false, deleted: false };
    fs.mkdirSync(dirOf(c), { recursive: true });
    fs.writeFileSync(fileOf(c, r), ''); fs.writeFileSync(idxOf(c, r), '');
    c.recordings.push(r); persist(c);
    return r;
  }

  // Le premier morceau contient les en-têtes Ogg. « offset » rend l'envoi répétable : un morceau déjà reçu est ignoré.
  function append(res, c, r, buf, q) {
    const offset = Number(q.get('offset')), from = seconds(q.get('from')), to = seconds(q.get('to'));
    if (!buf.length || !Number.isInteger(offset) || from === null || to === null || to < from) return send(res, 400, { error: 'Morceau audio invalide.' });
    if (offset + buf.length <= r.size) return send(res, 200, { size: r.size });
    if (offset !== r.size) return send(res, 409, { error: 'Morceau audio inattendu.', size: r.size });
    if (r.size === 0 && buf.toString('latin1', 0, 4) !== 'OggS') return send(res, 400, { error: 'Format audio non pris en charge.' });
    if (r.size + buf.length > MAX_FILE) return send(res, 413, { error: 'Enregistrement trop long.' });
    try {
      // écrit à la position connue : écrase un éventuel reste laissé par un arrêt brutal
      const fd = fs.openSync(fileOf(c, r), 'r+');
      try { let n = 0; while (n < buf.length) n += fs.writeSync(fd, buf, n, buf.length - n, r.size + n); } finally { fs.closeSync(fd); }
      if (r.size > 0) fs.appendFileSync(idxOf(c, r), `${from} ${to} ${r.size}\n`);
    } catch (e) {
      if (e.code === 'ENOSPC') return send(res, 507, { error: 'Le disque du serveur est plein : supprime d’anciens enregistrements.' });
      throw e;
    }
    if (r.size === 0) r.head = buf.length;
    r.size += buf.length; r.dur = Math.max(r.dur, to); r.last = Date.now(); persist(c);
    return send(res, 200, { size: r.size });
  }

  // Extrait lisible seul : en-têtes + morceaux qui couvrent [from, to]. X-Slice-Start donne l'instant réel du début.
  function slice(res, c, r, q) {
    const from = seconds(q.get('from')), to = seconds(q.get('to'));
    if (from === null || to === null || to <= from || to - from > MAX_SLICE) return send(res, 400, { error: 'Extrait invalide.' });
    const marks = new Map();
    for (const line of fs.readFileSync(idxOf(c, r), 'utf8').split('\n')) {
      const [a, b, at] = line.split(' ').map(Number);
      if (at >= r.head && at < r.size) marks.set(at, { a, b, at });
    }
    const list = [...marks.values()].sort((x, y) => x.at - y.at);
    const first = list.findIndex(m => m.b > from);
    if (first < 0) return send(res, 404, { error: 'Extrait introuvable.' });
    let last = first; while (last + 1 < list.length && list[last + 1].a < to) last++;
    const start = list[first].at, end = last + 1 < list.length ? list[last + 1].at : r.size;
    const out = Buffer.alloc(r.head + end - start), fd = fs.openSync(fileOf(c, r), 'r');
    try { fs.readSync(fd, out, 0, r.head, 0); fs.readSync(fd, out, r.head, end - start, start); } finally { fs.closeSync(fd); }
    res.writeHead(200, { 'Content-Type': 'audio/ogg', 'Content-Length': out.length, 'Cache-Control': 'no-store', 'X-Slice-Start': String(list[first].a) });
    res.end(out);
  }

  function stream(req, res, c, r, q) {
    if (!r.size) return send(res, 404, { error: 'Enregistrement vide.' });
    const head = { 'Content-Type': 'audio/ogg', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-cache' };
    if (q.get('dl')) {
      const name = `${c.title} - ${new Date(r.created).toLocaleDateString('fr-CA')}.ogg`.replace(/[\u0000-\u001f\\/:*?"<>|]/g, ' ');
      head['Content-Disposition'] = `attachment; filename="cours.ogg"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()]/g, escape)}`;
    }
    let start = 0, end = r.size - 1, code = 200;
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(end, +m[2]); } else start = Math.max(0, r.size - +m[2]);
      if (start > end) return send(res, 416, { error: 'Plage invalide.' }, { 'Content-Range': `bytes */${r.size}` });
      code = 206; head['Content-Range'] = `bytes ${start}-${end}/${r.size}`;
    }
    head['Content-Length'] = end - start + 1;
    const s = fs.createReadStream(fileOf(c, r), { start, end });
    s.on('open', () => { res.writeHead(code, head); s.pipe(res); });
    s.on('error', () => { if (res.headersSent) res.destroy(); else send(res, 404, { error: 'Fichier audio introuvable.' }); });
    res.on('close', () => s.destroy());
  }

  /** Traite les routes /api/courses/:id/audio… ; renvoie false si la route n'est pas pour nous. */
  async function handle(req, res, url, p) {
    const k = p.match(ROUTE); if (!k) return false;
    const m = req.method, q = url.searchParams;
    const c = courses.get(k[1]); if (!c) { send(res, 404, { error: 'Cours introuvable' }); return true; }
    if (!k[2]) {
      if (m === 'POST') send(res, 201, create(c, await readBody(req, 4096)));
      else send(res, 405, { error: 'Méthode non permise' });
      return true;
    }
    const r = (c.recordings || []).find(x => x.id === k[2] && !x.deleted);
    if (!r) { send(res, 404, { error: 'Enregistrement introuvable' }); return true; }
    if (k[3]) { if (m === 'GET') slice(res, c, r, q); else send(res, 405, { error: 'Méthode non permise' }); }
    else if (m === 'GET') stream(req, res, c, r, q);
    else if (m === 'POST') append(res, c, r, await readRaw(req, MAX_CHUNK), q);
    else if (m === 'PATCH') { r.done = true; persist(c); send(res, 200, r); }
    else if (m === 'DELETE') {
      // la fiche reste (marquée supprimée) pour que les repères de temps des autres enregistrements ne bougent pas
      for (const f of [fileOf(c, r), idxOf(c, r)]) fs.rmSync(f, { force: true });
      r.deleted = true; r.done = true; r.size = 0; persist(c); send(res, 200, { ok: true });
    } else send(res, 405, { error: 'Méthode non permise' });
    return true;
  }

  /** Avancement de la transcription, enregistré avec le texte : { enregistrement: secondes déjà transcrites }. */
  function setProgress(c, progress) {
    for (const r of c.recordings || []) { const t = seconds(progress && progress[r.id]); if (t !== null) r.tr = Math.max(r.tr, t); }
  }

  const removeAll = c => fs.rmSync(dirOf(c), { recursive: true, force: true });
  return { handle, setProgress, removeAll };
};
