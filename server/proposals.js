'use strict';
// Notes proposées par les élèves. Elles attendent dans le cours, à part (c.proposals) : ni l'analyse, ni la recherche, ni les autres élèves ne les voient.
// Le compte principal accepte (la note rejoint c.notes, au nom de l'élève) ou refuse (le fichier est effacé). L'élève garde l'état de sa proposition.
// Une proposition : une note { id, name, ext, kind, size, added, text } plus { by: id de l'élève, author: son nom, state: 'wait' | 'ok' | 'no' }.
const fs = require('fs');

const PER_COURSE = 5, PER_STUDENT = 20, MAX_FILE = 20 * 1024 * 1024, MAX_NOTES = 20;
const NO_METHOD = [405, { error: 'Méthode non permise' }], MISSING = [404, { error: 'Proposition introuvable' }];
/** Sans le texte ni les champs internes, pour l'affichage. */
const show = ({ id, name, kind, size, added, author, state }) => ({ id, name, kind, size, added, author, state });
const close = (x, state) => { const { text, ...rest } = x; return { ...rest, state }; };

/** textNote et fileNote : créent une note (texte collé, fichier) ou renvoient { error } ; authorFor : fiche d'auteur d'un élève. */
module.exports = function createProposals({ courses, persist, readBody, readRaw, sendNote, noteFile, textNote, fileNote, authorFor }) {
  const drop = (c, x) => fs.rmSync(noteFile(c, x), { force: true });
  const waiting = c => (c.proposals || []).filter(x => x.state === 'wait');
  const mine = (c, user) => (c.proposals || []).filter(x => x.by === user.id);
  const save = (c, list) => { c.proposals = list; persist(c); };

  /** Ce qu'un élève fait de ses propositions : /proposals[/text | /<id>[/file]]. Renvoie [code, réponse], ou rien si la réponse est déjà partie. */
  async function student(req, res, url, c, user, id, file) {
    const m = req.method;
    if (m === 'POST' && (!id || id === 'text')) {
      const full = () => mine(c, user).filter(x => x.state === 'wait').length >= PER_COURSE ? 'Tu as déjà ' + PER_COURSE + ' propositions en attente pour ce cours.'
        : [...courses.values()].flatMap(waiting).filter(x => x.by === user.id).length >= PER_STUDENT ? 'Tu as déjà ' + PER_STUDENT + ' propositions en attente. Attends la réponse avant d’en envoyer d’autres.' : '';
      if (full()) return [409, { error: full() }];
      const body = id ? await readBody(req, 2 * 1024 * 1024) : await readRaw(req, MAX_FILE);
      if (full()) return [409, { error: full() }];   // plusieurs envois en même temps
      const n = id ? textNote(c, body) : fileNote(c, body, url.searchParams.get('name')); if (n.error) return [400, { error: n.error }];
      const x = { ...n, by: user.id, author: user.info().name, state: 'wait' };
      save(c, [...(c.proposals || []), x]); return [201, show(x)];
    }
    const x = mine(c, user).find(p => p.id === id); if (!x) return MISSING;
    if (m === 'GET' && file) return x.state === 'wait' ? void sendNote(res, c, x) : MISSING;
    if (m !== 'DELETE' || file) return NO_METHOD;
    if (x.state === 'wait') drop(c, x);   // une note déjà acceptée reste dans le cours
    save(c, c.proposals.filter(p => p !== x)); return [200, { ok: true }];
  }

  /** Ce que le compte principal en fait : lire le fichier, ou répondre { accept }. */
  async function owner(req, res, c, id, file) {
    const x = waiting(c).find(p => p.id === id); if (!x) return [404, { error: 'Cette proposition n’attend plus de réponse.' }];
    if (req.method === 'GET' && file) return void sendNote(res, c, x);
    if (req.method !== 'POST' || file) return NO_METHOD;
    const { accept } = await readBody(req, 1024); if (typeof accept !== 'boolean') return [400, { error: 'Réponse invalide.' }];
    if (!waiting(c).includes(x)) return MISSING;
    if (accept) {
      if ((c.notes || []).length >= MAX_NOTES) return [409, { error: 'Ce cours a déjà ' + MAX_NOTES + ' supports et notes. Retires-en un pour accepter celle-ci.' }];
      const { by, author, state, ...note } = x;
      c.notes = [...(c.notes || []), { ...note, studentId: authorFor(by, author) }];
    } else drop(c, x);
    save(c, c.proposals.map(p => p === x ? close(x, accept ? 'ok' : 'no') : p)); return [200, { ok: true }];
  }

  /** Un compte effacé n'a plus de proposition ; les notes déjà acceptées restent dans les cours. */
  function forget(memberId) {
    for (const c of courses.values()) {
      const own = (c.proposals || []).filter(x => x.by === memberId); if (!own.length) continue;
      own.filter(x => x.state === 'wait').forEach(x => drop(c, x)); save(c, c.proposals.filter(x => x.by !== memberId));
    }
  }
  return { student, owner, forget, waiting: c => waiting(c).map(show), mine: (c, user) => mine(c, user).map(show) };
};
