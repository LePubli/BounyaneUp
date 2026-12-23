/* Notes proposées par les élèves : la carte « Proposer mes notes » d'un élève, et « Notes à valider » pour le compte principal. Serveur : server/proposals.js. */

const STATE = { wait: ['', 'En attente'], ok: [' ok', 'Acceptée'], no: [' bad', 'Refusée'] };
const FILES = /\.(pdf|jpe?g|png|webp)$/i, MAX = 20 * 1024 * 1024;

/** @param {{ h: Function, icon: Function, api: Function, flash: Function, fmtSize: Function, go: Function, sync: () => Promise, redraw: () => void }} app   sync relit les cours et les auteurs sur le serveur, redraw redessine la page */
export function createProposals({ h, icon, api, flash, fmtSize, go, sync, redraw }) {
  let busy = '', writing = '';   // busy : cours où un envoi est en cours, ou proposition en train d'être traitée ; writing : cours où le texte est ouvert
  const base = c => '/api/courses/' + c.id + '/proposals', refresh = async () => { await sync(); redraw(); };

  /* ---------- élève ---------- */
  async function sendFiles(c, files) {
    busy = c.id; redraw(); let sent = 0;
    for (const f of files) {
      if (!FILES.test(f.name) && !/pdf|image\/(jpeg|png|webp)/.test(f.type)) { flash('Formats acceptés : PDF, JPG, PNG, WEBP.'); continue; }
      if (f.size > MAX) { flash('« ' + f.name + ' » dépasse 20 Mo.'); continue; }
      try {
        const r = await fetch(base(c) + '?name=' + encodeURIComponent(f.name), { method: 'POST', headers: { 'Content-Type': f.type || 'application/octet-stream' }, body: f, credentials: 'same-origin' });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Envoi impossible (' + r.status + ')');
        sent++;
      } catch (e) { flash(e.message); }
    }
    busy = '';
    if (sent) flash(sent > 1 ? 'Notes envoyées. Tu verras ici la réponse.' : 'Note envoyée. Tu verras ici la réponse.');
    await refresh().catch(e => { flash(e.message); redraw(); });
  }
  function textForm(c) {
    const name = h('input', { class: 'sub-in grow', dir: 'auto', placeholder: 'Titre (ex. Mes notes sur l’introduction)', 'aria-label': 'Titre de tes notes' }), text = h('textarea', { class: 'transcript', dir: 'auto', placeholder: 'Écris ou colle tes notes ici…', 'aria-label': 'Texte de tes notes', style: 'min-height:160px' });
    return h('form', { style: 'margin-top:14px', onsubmit: async e => {
      e.preventDefault();
      try { await api(base(c) + '/text', { method: 'POST', body: { name: name.value, text: text.value } }); writing = ''; flash('Note envoyée. Tu verras ici la réponse.'); await refresh(); } catch (x) { flash(x.message); }
    } }, h('div', { class: 'row', style: 'margin-bottom:10px' }, name), text,
    h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'btn pri' }, 'Envoyer'), h('button', { class: 'btn ghost', type: 'button', onclick: () => { writing = ''; redraw(); } }, 'Annuler')));
  }
  const nameOf = (c, x, open) => open ? h('a', { class: 'nname', href: base(c) + '/' + x.id + '/file', target: '_blank', rel: 'noopener', dir: 'auto' }, x.name) : h('span', { class: 'nname', dir: 'auto' }, x.name);
  const mark = x => h('div', { class: 'nico', style: '--sc:var(--acc)' }, icon(x.kind === 'pdf' ? 'book' : x.kind === 'text' ? 'spark' : 'upload', 20));
  function mineRow(c, x) {
    const [tone, label] = STATE[x.state];
    const drop = async () => { if (x.state === 'wait' && !confirm('Retirer « ' + x.name + ' » ?')) return; try { await api(base(c) + '/' + x.id, { method: 'DELETE' }); await refresh(); } catch (e) { flash(e.message); } };
    return h('div', { class: 'note' }, mark(x), h('div', { class: 'ninfo' }, nameOf(c, x, x.state === 'wait'), h('div', { class: 'row small mute', style: 'gap:8px;flex-wrap:wrap' }, fmtSize(x.size), h('span', { class: 'chip' + tone }, label))),
      h('button', { class: 'btn sm ghost', onclick: drop }, x.state === 'wait' ? 'Retirer' : 'Masquer'));
  }
  /** Carte de l'onglet « Source », pour un élève. */
  function propose(c) {
    const list = c.proposals || [], input = h('input', { type: 'file', accept: 'application/pdf,image/jpeg,image/png,image/webp,.pdf', multiple: true, hidden: true, onchange: e => sendFiles(c, [...e.target.files]) });
    return h('div', { class: 'card', id: 'sec-proposals' }, h('h2', {}, 'Proposer mes notes'),
      h('p', { class: 'mute small' }, 'Partage tes notes sur ce cours, en photo, en PDF ou en texte. La personne qui gère le cours les lit, puis les accepte ou les refuse. Une note acceptée peut enrichir le résumé commun, avec ton nom.'),
      writing === c.id ? textForm(c) : h('div', { class: 'row' }, h('button', { class: 'btn', disabled: busy === c.id, onclick: () => input.click() }, icon('upload', 17), busy === c.id ? 'Envoi en cours…' : 'Choisir un fichier'), h('button', { class: 'btn', onclick: () => { writing = c.id; redraw(); } }, 'Écrire une note'), input),
      list.length ? h('div', { class: 'nlist', style: 'margin-top:16px' }, list.map(x => mineRow(c, x))) : null);
  }

  /* ---------- compte principal ---------- */
  function askRow(c, x, named) {
    const answer = async accept => {
      if (!accept && !confirm('Refuser « ' + x.name + ' » ? Le fichier est effacé et ' + x.author + ' voit ta réponse.')) return;
      busy = x.id; redraw();
      try { await api(base(c) + '/' + x.id, { method: 'POST', body: { accept } }); flash(accept ? 'Note acceptée. Relance l’analyse du cours pour l’intégrer.' : 'Note refusée.'); } catch (e) { flash(e.message); }
      busy = ''; await refresh().catch(e => { flash(e.message); redraw(); });
    };
    return h('div', { class: 'note ask' }, mark(x), h('div', { class: 'ninfo' }, nameOf(c, x, true), h('div', { class: 'small mute', dir: 'auto' }, 'Par ' + x.author + ' · ' + fmtSize(x.size), named ? [' · ', h('a', { href: '#/c/' + c.id + '/proposals', onclick: e => { e.preventDefault(); go('#/c/' + c.id + '/proposals'); } }, c.title)] : null)),
      h('div', { class: 'row' }, h('button', { class: 'btn sm pri', disabled: busy === x.id, onclick: () => answer(true) }, 'Accepter'), h('button', { class: 'btn sm ghost danger', disabled: busy === x.id, onclick: () => answer(false) }, 'Refuser')));
  }
  /** Carte « Notes à valider » pour ces cours ; « named » affiche le cours de chaque note. Rien s'il n'y en a pas. */
  function review(list, named) {
    const rows = list.flatMap(c => (c.proposals || []).map(x => askRow(c, x, named)));
    return rows.length ? h('div', { class: 'card', id: 'sec-proposals' }, h('h2', {}, 'Notes à valider (' + rows.length + ')'),
      h('p', { class: 'mute small' }, 'Tes élèves proposent ces notes. Ouvre-les avant de répondre : une note acceptée rejoint celles du cours et sert à la prochaine analyse.'), h('div', { class: 'nlist' }, rows)) : null;
  }
  return { propose, review };
}
