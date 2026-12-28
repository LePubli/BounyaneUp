'use strict';
// Tout ce qu'un élève peut voir et faire. Une route absente d'ici lui est refusée : une nouvelle route de l'appli reste donc fermée aux élèves par défaut.
// Il peut proposer des notes (proposals.js). Il voit les cours analysés de ses modules, sans les notes personnelles, les marqueurs ni les scores du compte principal. Sa progression est la sienne.
// Un visiteur entré par un lien de partage (rôle « guest ») voit la même chose pour un seul module, sans le son. Il peut essayer fiches, quiz et examen : la réponse est calculée, rien n'est gardé.
// Aucune de ces routes ne fait appel à Claude : l'abonnement ne sert que les demandes de son titulaire.
const { gradeCard, countReview, resetTargets, quizEntry, examEntry, setDay, DAY_RE } = require('./study');

module.exports = function createStudent({ courses, proposals, getMeta, members, send, readBody, audio, sendNote, search, light }) {
  const canSee = (user, c) => !!c && !!c.analysis && user.modules.includes(c.moduleId);
  const isGuest = user => user.role === 'guest', progressOf = user => isGuest(user) ? { cards: {}, quiz: {}, exams: {}, days: {}, activity: {} } : members.progress(user.id);
  const hears = user => members.shareAudio && !isGuest(user);
  const isSupport = n => n.role === 'support';

  const cardsOf = (c, p) => { const own = p.cards[c.id] || {}; return (c.cards || []).map(({ id, q, a }) => ({ id, q, a, ...own[id] })); };
  const actionsOf = (c, p) => (c.actions || []).map(a => ({ id: a.id, text: a.text, days: p.days[a.id] || [] }));
  /** Un cours tel que l'élève le voit ; « full » ajoute la transcription et le texte des supports. */
  function courseFor(user, c, full) {
    const p = progressOf(user), { notesUsed, ...analysis } = c.analysis, supports = (c.notes || []).filter(isSupport), base = light({ ...c, notes: supports });
    return {
      id: c.id, title: c.title, subject: c.subject, subjectId: c.subjectId, moduleId: c.moduleId, teacherId: c.teacherId, number: c.number, period: c.period, source: c.source, created: c.created, updated: c.updated,
      words: base.words, status: { stage: 'done', msg: '' }, analysis,
      // un chapitre tiré de notes personnelles garde son titre, sans renvoi vers ces notes
      chapters: (c.chapters || []).map(k => k.note && !supports.some(n => n.id === k.note) ? { title: k.title, gist: k.gist, locked: true } : k),
      cards: cardsOf(c, p), actions: actionsOf(c, p), quizScores: p.quiz[c.id] || [],
      recordings: hears(user) ? (c.recordings || []).filter(r => r.done && !r.deleted).map(({ id, kind, created, last, base: from, dur, size }) => ({ id, kind, created, last, base: from, dur, size, tr: dur, done: true })) : [],
      proposals: proposals.mine(c, user), notes: full ? supports : base.notes, ...(full ? { transcript: c.transcript } : {})
    };
  }
  function moduleFor(user, mo) {
    return {
      until: user.access.find(a => a.id === mo.id).until,   // fin de l'accès, null sans limite
      id: mo.id, name: mo.name, subjectId: mo.subjectId, closed: mo.closed, closedAt: mo.closedAt, created: mo.created, book: !!mo.book, days: mo.days, synth: mo.synth, exam: mo.exam,
      status: { stage: 'idle', msg: '' }, terms: (mo.terms || []).filter(t => t.ok).map(({ id, fr, ar, def }) => ({ id, fr, ar, def, ok: true, heard: [] })), scores: progressOf(user).exams[mo.id] || []
    };
  }
  const visible = user => [...courses.values()].filter(c => canSee(user, c));
  const modulesOf = user => getMeta().modules.filter(mo => user.modules.includes(mo.id));
  function metaFor(user) {
    const meta = getMeta(), mods = modulesOf(user), list = visible(user), nameOf = id => meta.modules.find(mo => mo.id === id).name;
    return {
      subjects: meta.subjects.filter(s => mods.some(mo => mo.subjectId === s.id) || list.some(c => c.subjectId === s.id)),
      teachers: meta.teachers.filter(t => list.some(c => c.teacherId === t.id)).map(({ id, name }) => ({ id, name })),
      students: [{ id: user.id, name: user.info().name, me: true }], modules: mods.map(mo => moduleFor(user, mo)), activity: progressOf(user).activity, fixes: [], ai: require('./ai').name(),
      ended: user.access.filter(a => !a.active).map(a => ({ id: a.id, name: nameOf(a.id), until: a.until }))
    };
  }

  const COURSE = /^\/api\/courses\/([a-f0-9]{12})(?:\/(quiz|cards\/(\d+)\/review|actions\/([a-f0-9]{10})|notes\/([a-f0-9]{10})\/(file|text)|audio\/[a-f0-9]{10}|proposals(?:\/(text|[a-f0-9]{10})(?:\/(file))?)?))?$/;
  /** Traite toutes les requêtes d'un élève connecté, sauf son compte et les invitations (server.js). */
  return async function handle(req, res, url, path, user) {
    const m = req.method, p = progressOf(user), done = (code, out) => { if (!isGuest(user)) members.saveProgress(user.id); return send(res, code, out); };
    if (m === 'GET' && path === '/api/meta') return send(res, 200, metaFor(user));
    if (m === 'GET' && path === '/api/courses') return send(res, 200, visible(user).map(c => courseFor(user, c)));
    if (m === 'GET' && path === '/api/search') return send(res, 200, search(url.searchParams.get('q') || '', visible(user).map(c => courseFor(user, c, true)), modulesOf(user).map(mo => moduleFor(user, mo))));

    if (m === 'POST' && path === '/api/progress/reset') {
      const b = await readBody(req, 1024), list = resetTargets(visible(user), b);
      if (!list) return send(res, 400, { error: 'Choisis un cours ou un module, et ce qu’il faut remettre à zéro.' });
      if (!list.length) return send(res, 404, { error: 'Cours introuvable' });
      for (const c of list) { if (b.cards) delete p.cards[c.id]; if (b.quiz) delete p.quiz[c.id]; }
      return done(200, { ok: true });
    }
    const ms = path.match(/^\/api\/meta\/modules\/([a-f0-9]{10})\/score$/);
    if (ms && m === 'POST') {
      const mo = modulesOf(user).find(x => x.id === ms[1]); if (!mo) return send(res, 404, { error: 'Module introuvable' });
      const entry = examEntry(mo, await readBody(req, 8192)); if (!entry) return send(res, 409, { error: 'Cet examen a été remplacé par un autre : recommence.' });
      p.exams[mo.id] = [...(p.exams[mo.id] || []), entry].slice(-50); return done(201, entry);
    }

    const k = path.match(COURSE);
    if (!k) return send(res, 403, { error: 'Cette action est réservée à la personne qui gère les cours.' });
    const c = courses.get(k[1]), [, , act, card, action, note, part, asked, file] = k;
    if (!canSee(user, c)) return send(res, 404, { error: 'Cours introuvable' });
    if (!act && m === 'GET') return send(res, 200, courseFor(user, c, true));
    if (act === 'quiz' && m === 'POST') {
      const entry = quizEntry(c, await readBody(req, 1024)); if (!entry) return send(res, 400, { error: 'Score invalide.' });
      p.quiz[c.id] = [...(p.quiz[c.id] || []), entry].slice(-50); return done(201, p.quiz[c.id]);
    }
    if (card !== undefined && m === 'POST') {
      const mine = cardsOf(c, p)[+card]; if (!mine) return send(res, 404, { error: 'Fiche introuvable' });
      gradeCard(mine, !!(await readBody(req, 1024)).ok); countReview(p.activity);
      const ids = new Set(c.cards.map(x => x.id)), { box, due, miss } = mine;
      p.cards[c.id] = { ...Object.fromEntries(Object.entries(p.cards[c.id] || {}).filter(([id]) => ids.has(id))), [mine.id]: { box, due, miss } };
      return done(200, { ok: true, card: mine });
    }
    if (action && m === 'PATCH') {
      if (!(c.actions || []).some(a => a.id === action)) return send(res, 404, { error: 'Action introuvable' });
      const b = await readBody(req, 1024); if (!DAY_RE.test(b.day)) return send(res, 400, { error: 'Jour invalide.' });
      p.days[action] = setDay(p.days[action] || [], b); return done(200, actionsOf(c, p));
    }
    if (note && m === 'GET') {
      const n = (c.notes || []).find(x => x.id === note && isSupport(x)); if (!n) return send(res, 404, { error: 'Fichier introuvable' });
      return part === 'text' ? send(res, 200, { text: n.text || '' }) : sendNote(res, c, n);
    }
    if (act && act.startsWith('proposals') && !isGuest(user)) { const out = await proposals.student(req, res, url, c, user, asked, file); return out && send(res, ...out); }
    if (act && act.startsWith('audio/') && m === 'GET' && hears(user)) return audio.handle(req, res, url, path);
    return send(res, 403, { error: 'Cette action est réservée à la personne qui gère les cours.' });
  };
};
