/* Fenêtre « Livre du module » : options à cocher, préparation du livre, un PDF par cours, livret court. Le contenu des pages est dans booklet.js. */

/** Fait les demandes par petits groupes, pour ne pas charger le serveur. */
async function inTurn(list, fn, size = 3) {
  const out = []; for (let i = 0; i < list.length; i += size) out.push(...await Promise.all(list.slice(i, i + size).map(fn))); return out;
}

/**
 * @param {object} app
 * @param {(c: object) => Promise<string>} app.transcript   transcription d'un cours, chargée si besoin
 * @param {(mo: object) => object[]} app.coursesOf          cours du module, dans l'ordre
 * @param {(c: object) => object} app.info                  ce que le livret d'un cours affiche en plus de l'analyse
 * @param {(n: object) => string} app.authorOf              auteur d'une note
 * @param {(mo: object) => object} app.moduleInfo         matière du module
 * @param {() => boolean} app.isOwner                                compte principal : lui seul voit les options
 */
export function createModuleBook({ h, icon, api, flash, showModal, booklets, transcript, coursesOf, info, moduleInfo, authorOf, readable, isSupport, isOwner }) {
  /** Texte d'un document, ou ses pages en images. Un fichier illisible laisse une phrase à sa place. */
  async function content(c, n, urls) {
    const url = '/api/courses/' + c.id + '/notes/' + n.id, by = isSupport(n) ? '' : authorOf(n);
    try {
      if (n.kind === 'text') return { name: n.name, by, text: (await api(url + '/text')).text };
      const pages = n.kind === 'pdf' ? (await api(url + '/pages')).pages : 1; if (!pages) throw new Error('PDF illisible');
      const images = await inTurn(Array.from({ length: pages }, (_, i) => n.kind === 'pdf' ? url + '/pages/' + (i + 1) : url + '/file'), async src => {
        const r = await fetch(src); if (!r.ok) throw new Error('page illisible');
        const u = URL.createObjectURL(await r.blob()); urls.push(u); return u;
      });
      return { name: n.name, by, images };
    } catch (e) { console.error(e); return { name: n.name, by, text: 'Ce document n’a pas pu être reproduit ici. Ouvre-le depuis le cours, dans l’onglet « Source ».', failed: true }; }
  }

  async function make(mo, list, want, say) {
    const urls = [], chapters = [];
    try {
      for (const [i, c] of list.entries()) {
        say('Lecture du cours ' + (i + 1) + ' sur ' + list.length + '…');
        const text = await transcript(c), notes = c.notes || [], docs = keep => inTurn(notes.filter(keep), n => content(c, n, urls), 1);
        chapters.push({ c, info: info(c), notes: want.notes ? await docs(n => !isSupport(n)) : [], docs: want.docs ? await docs(isSupport) : [], passages: want.said ? readable(text) : [] });
      }
      const failed = chapters.flatMap(x => [...x.notes, ...x.docs]).filter(x => x.failed).length;
      if (failed) flash(failed > 1 ? failed + ' documents n’ont pas pu être reproduits.' : 'Un document n’a pas pu être reproduit.');
      await booklets.book(mo, chapters, { ...moduleInfo(mo), teachers: [...new Set(chapters.map(x => x.info.teacher).filter(Boolean))], onstep: (n, all) => say('Mise en page : ' + Math.round(n / all * 100) + ' %') });
    } finally { urls.forEach(u => URL.revokeObjectURL(u)); }
  }

  /** Ouvre la fenêtre. list : cours analysés ; les autres n'ont rien à imprimer. */
  function open(mo) {
    const all = coursesOf(mo), list = all.filter(c => c.analysis), left = all.length - list.length, docs = list.flatMap(c => c.notes || []);
    const want = { notes: false, said: false, docs: false }, plural = (n, one, many) => n + ' ' + (n > 1 ? many : one);
    const status = h('p', { class: 'mute small', role: 'status', style: 'margin:0' });
    let busy = false;
    const work = async (button, fn) => {
      if (busy) return; busy = true; button.disabled = true;
      try { await fn(); } catch (e) { console.error(e); flash('Impression impossible : ' + e.message); } finally { busy = false; button.disabled = false; status.textContent = ''; }
    };
    const option = (key, label, hint, n) => h('label', { class: 'bookopt' + (n ? '' : ' off') }, h('input', { type: 'checkbox', disabled: !n, onchange: e => { want[key] = e.target.checked; } }), h('span', {}, h('b', {}, label), h('small', { class: 'mute' }, n ? hint : 'Rien à ajouter dans ce module')));
    const nNotes = docs.filter(n => !isSupport(n)).length, nDocs = docs.length - nNotes, words = list.reduce((n, c) => n + (c.words || 0), 0);
    const options = isOwner() ? h('div', { class: 'bookopts' }, h('b', {}, 'Ajouter à la fin'),
      option('notes', 'Mes notes personnelles', plural(nNotes, 'document', 'documents') + ', y compris les notes de camarades ajoutées aux cours', nNotes),
      option('said', 'La transcription complète', words.toLocaleString('fr-FR') + ' mots, soit environ ' + plural(Math.max(1, Math.round(words / 480)), 'page', 'pages'), words),
      option('docs', 'Les PDF du professeur', plural(nDocs, 'document', 'documents') + '. Partage-les seulement avec son accord.', nDocs)) : null;
    const go = h('button', { class: 'btn pri', onclick: () => work(go, () => make(mo, list, want, x => { status.textContent = x; })) }, icon('down', 18), 'Télécharger le livre');

    // le navigateur n'enregistre qu'un PDF par fenêtre d'impression : un clic par cours, le bouton passe seul au suivant
    const saved = new Set(), rows = h('div', { class: 'bookrows' }), next = h('button', { class: 'btn', onclick: () => work(next, () => one(list.find(c => !saved.has(c)) || list[0])) });
    const name = c => (c.number ? c.number + '. ' : '') + c.title;
    const one = async c => { await transcript(c); await booklets.course(c, info(c)); saved.add(c); draw(); };
    function draw() {
      const at = list.findIndex(c => !saved.has(c));
      next.replaceChildren(icon('down', 18), at < 0 ? 'Recommencer au premier cours' : 'Télécharger le cours ' + (at + 1) + ' sur ' + list.length); if (at < 0) saved.clear();
      rows.replaceChildren(...list.map(c => { const b = h('button', { class: 'bookrow', onclick: () => work(b, () => one(c)) }, h('span', { dir: 'auto' }, name(c)), h('small', { class: 'mute' }, saved.has(c) ? '✓ Ouvert' : 'PDF')); return b; }));
    }
    draw();
    const short = h('button', { class: 'btn ghost', onclick: () => work(short, () => booklets.module(mo, list, moduleInfo(mo))) }, 'Livret court');
    showModal('Livre du module', mo.name, h('div', { class: 'guide' },
      h('p', { style: 'margin:0' }, 'Un seul PDF : sommaire cliquable, synthèse et carte du module, un chapitre par cours, glossaire et fiches de révision.'),
      left ? h('p', { class: 'mute small', style: 'margin:0' }, left > 1 ? left + ' cours ne sont pas encore analysés : ils n’y seront pas.' : 'Un cours n’est pas encore analysé : il n’y sera pas.') : null,
      options, h('div', { class: 'row' }, go, status), h('p', { class: 'mute small', style: 'margin:0' }, 'Dans la fenêtre qui s’ouvre, choisis « Enregistrer au format PDF » et laisse « Graphiques d’arrière-plan » coché.'),
      h('details', { class: 'bookmore' }, h('summary', {}, 'Un PDF par cours'), h('p', { class: 'mute small' }, 'Une fenêtre s’ouvre pour chaque cours. Le bouton passe au suivant après chaque enregistrement.'), next, rows),
      h('div', { class: 'row' }, short, h('span', { class: 'mute small' }, 'Synthèse, points essentiels, glossaire et fiches, sans le détail des cours.'))));
  }
  return { open };
}
