'use strict';
// Analyse d'un cours par Claude, via le CLI `claude -p` (ton abonnement, aucune API payante).
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Le CLI vient soit d'une installation globale (Docker), soit de node_modules (Git Deploy / Nixpacks).
const LOCAL_CLAUDE = path.join(__dirname, '..', 'node_modules', '.bin', 'claude');
const [CLAUDE_BIN, ...CLAUDE_PREFIX] = (process.env.CLAUDE_BIN || (fs.existsSync(LOCAL_CLAUDE) ? LOCAL_CLAUDE : 'claude')).split(' '); // CLAUDE_BIN sert aux tests
const CLAUDE_MODEL = (process.env.CLAUDE_MODEL || '').trim();

class ClaudeError extends Error {}

function runOnce(args, prompt, cwd, timeoutMs) {
  return new Promise((resolve, reject) => {
    let child;
    try { child = spawn(CLAUDE_BIN, [...CLAUDE_PREFIX, ...args], { cwd, env: process.env }); }
    catch (e) { return reject(new ClaudeError("Claude Code n'est pas installé dans le conteneur.")); }
    let out = '', err = '', done = false;
    const timer = setTimeout(() => { if (!done) { done = true; child.kill('SIGKILL'); reject(new ClaudeError('Claude a mis trop de temps à répondre.')); } }, timeoutMs);
    child.stdout.on('data', d => out += d);
    child.stderr.on('data', d => err += d);
    child.on('error', e => { if (done) return; done = true; clearTimeout(timer); reject(new ClaudeError(e.code === 'ENOENT' ? "Claude Code n'est pas installé dans le conteneur." : 'Impossible de lancer Claude : ' + e.message)); });
    child.on('close', code => { if (done) return; done = true; clearTimeout(timer); resolve({ code, out, err }); });
    child.stdin.on('error', () => {});
    child.stdin.end(prompt);
  });
}

async function runClaude(prompt, timeoutMs = 15 * 60 * 1000, files = null) {
  const base = ['-p', '--output-format', 'text'];
  if (CLAUDE_MODEL) base.push('--model', CLAUDE_MODEL);
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-'));
  if (files) for (const [name, buf] of Object.entries(files)) fs.writeFileSync(path.join(cwd, name), buf);
  try {
    let last = '';
    const variants = files ? [[...base, '--allowedTools', 'Read'], [...base, '--allowed-tools', 'Read']] : [[...base, '--tools', ''], base];
    for (const args of variants) { // 2e essai si la version ne connaît pas --tools
      const r = await runOnce(args, prompt, cwd, timeoutMs);
      if (r.code === 0 && r.out.trim()) return r.out;
      last = (r.err || r.out || '').trim();
      if (!/unknown (option|argument)/i.test(last)) break;
    }
    const low = last.toLowerCase();
    if (/(log ?in|not logged|authenticat|oauth|token|credential|401)/.test(low)) throw new ClaudeError("Claude n'est pas connecté sur le serveur (voir README : CLAUDE_CODE_OAUTH_TOKEN).");
    if (/(rate limit|usage limit|quota|429|limit reached)/.test(low)) throw new ClaudeError("Limite d'usage de ton abonnement Claude atteinte. Réessaie plus tard : la transcription est gardée.");
    throw new ClaudeError('Erreur Claude : ' + (last.slice(0, 300) || 'réponse vide'));
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
}

// Vérifie que Claude répond (page « Mon compte »).
const testClaude = () => runClaude('Réponds uniquement par le mot OK.', 90 * 1000);

function parseJSON(text) {
  let s = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < a) throw new ClaudeError('Réponse de Claude sans JSON, réessaie.');
  s = s.slice(a, b + 1);
  try { return JSON.parse(s); } catch {}
  try { return JSON.parse(s.replace(/,\s*([}\]])/g, '$1')); } catch { throw new ClaudeError('Réponse de Claude illisible, réessaie.'); }
}

/* ------------------------------ prompts ------------------------------ */
const ctx = c => `Matière : ${c.subject || 'non précisée'}. Titre : ${c.title}.`;
// Termes validés du module (server/glossary.js) : Claude les reconnaît même mal transcrits et les écrit toujours pareil.
const gloss = c => c.glossary ? `\nGLOSSAIRE DU MODULE (écris toujours ces termes ainsi, même s'ils sont mal transcrits) :\n${c.glossary}\n` : '';
const pNotes = (txt, c) => `Voici un extrait de la transcription brute d'un cours (${ctx(c)}). Elle vient de la reconnaissance vocale : corrige mentalement les erreurs avec le contexte. Rédige des notes détaillées et fidèles sous forme de listes : définitions, noms propres, dates, références, exemples, arguments, avec leurs liens logiques. N'invente rien. Même langue que le cours (garde les termes arabes ou techniques d'origine).\n${gloss(c)}\nEXTRAIT :\n${txt}`;
const FUSION = `\nLe contenu ci-dessous réunit selon les cas la TRANSCRIPTION du cours, des SUPPORTS donnés par le professeur et des NOTES d'élèves (les miennes et celles de camarades, nommées). Fusionne-les : la transcription et les supports du professeur font référence ; un support peut couvrir plus que ce cours : quand il y a une transcription, ne garde du support que ce qui se rapporte au cours ; complète-la avec ce que les notes apportent (définitions, exemples, précisions, schémas décrits) ; corrige les erreurs de reconnaissance vocale grâce aux notes ; quand deux sources se contredisent sur un point important (date, chiffre, définition), signale-le entre parenthèses en nommant la source, par exemple (selon les notes de Sara : …) ou (selon le support : …) ; quand une information ne vient que des notes d'un élève, mentionne-le. N'invente rien.\n`;
const pA = (src, c, fusion) => `Tu es un assistant pédagogique. Voici la transcription brute d'un cours (${ctx(c)}).${fusion ? FUSION : ''} Elle vient de la reconnaissance vocale et peut contenir des erreurs (surtout sur les mots arabes et les noms propres) : corrige-les avec le contexte, sans rien inventer. Écris en français et garde les termes arabes ou techniques d'origine.
${gloss(c)}
Réponds UNIQUEMENT par un objet JSON valide, sans texte autour, de cette forme :
{"title":"titre court du cours","summary":"résumé en 4 à 6 paragraphes","keyPoints":["6 à 12 points clés, une phrase chacun"],"flashcards":[{"q":"question précise","a":"réponse courte"}],"quiz":[{"q":"question","choices":["A","B","C","D"],"answer":0,"explain":"pourquoi, en une phrase"}]}
Mise en forme du résumé : 4 à 6 paragraphes de 2 à 4 phrases, séparés par une ligne vide (écris \\n\\n dans la chaîne JSON) ; chaque paragraphe traite une idée et commence par une phrase qui la pose ; mets entre doubles astérisques (**comme ceci**) les mots, notions, noms propres et dates vraiment importants, 3 à 6 par paragraphe, jamais plus. Fais pareil dans les points clés : un ou deux termes essentiels en **gras** par point.
Contraintes : 12 à 25 flashcards qui couvrent tout le cours (définitions, distinctions, dates, causes, exemples) ; 5 à 8 questions de quiz avec 4 choix, "answer" = index (0 à 3) de la bonne réponse.

COURS :
${src}`;
const pB = (src, c, names, fusion) => `Tu es un assistant pédagogique. À partir de ce cours (${ctx(c)}), construis une carte mentale et un réseau de notions.${fusion ? FUSION : ''} Écris en français.
${gloss(c)}
Réponds UNIQUEMENT par un objet JSON valide, sans texte autour :
{"mindmap":{"t":"sujet central","c":[{"t":"branche","c":[{"t":"sous-point","c":[]}]}]},"concepts":[{"name":"notion","def":"définition en une ou deux phrases","links":[{"to":"autre notion","rel":"relation en 1 à 3 mots (cause de, fait partie de, s'oppose à, exemple de...)"}]}]}
Contraintes : mindmap sur 3 niveaux au maximum, 4 à 7 branches, chaque texte de 1 à 8 mots ; 8 à 25 concepts, noms courts et canoniques ; chaque concept a 1 à 4 liens vers d'autres concepts du cours${names.length ? ' OU vers des notions déjà connues de mes autres cours.\nNotions déjà connues (réutilise EXACTEMENT ce nom quand c\'est la même notion, et crée des liens vers elles quand c\'est pertinent) : ' + names.join(' | ') : '.'}

COURS :
${src}`;

const pT = (src, c) => `Voici un cours (${ctx(c)}), découpé en passages numérotés [#1], [#2]… S'il vient d'une reconnaissance vocale réglée sur le français, les termes arabes y sont souvent mal écrits.
1. Découpe le cours en chapitres, dans l'ordre : chaque chapitre commence au passage où le sujet change.
2. Relève les termes arabes ou techniques importants, y compris ceux que tu reconnais sous une forme déformée.
3. Relève une ou deux actions concrètes que le professeur recommande ou que le cours appelle clairement, assez simples pour être faites chaque jour pendant une semaine.
N'invente rien qui soit absent du cours. Pour les actions, n'ajoute ni avis religieux, ni obligation, ni nombre qui ne soit pas dans le cours.
${gloss(c)}
Réponds UNIQUEMENT par un objet JSON valide, sans texte autour :
{"actions":["action à la deuxième personne, 20 mots au maximum"],"chapters":[{"at":1,"title":"titre court","gist":"ce qui y est expliqué, en une phrase"}],"terms":[{"fr":"translittération simple et lisible en lettres latines","ar":"écriture arabe, vide si le terme n'est pas arabe","def":"sens donné dans le cours, en une phrase courte","heard":["formes déformées, copiées EXACTEMENT du texte"],"sure":true}]}
Contraintes : 2 actions au maximum, liste vide si le cours n'en contient aucune ; 3 à 12 chapitres (un seul si le cours est très court), "at" = numéro d'un passage existant, le premier chapitre commence au passage 1 ; 40 termes au maximum ; "sure" vaut false dès que tu hésites sur le mot, son écriture arabe ou son sens ; "heard" ne contient jamais un mot français courant, car il servira à corriger le texte ; pour un terme déjà dans le glossaire, reprends exactement sa translittération.

COURS :
${src}`;

/**
 * Chapitres, termes et actions à mettre en pratique d'un cours. Un chapitre renvoie au texte : { title, gist, note, t, quote }.
 * « note » est vide pour la transcription, sinon l'identifiant de la note ; « t » n'existe que si le passage a un repère de temps.
 */
async function explore(course, notes = []) {
  const { readable, quoteOf } = await import('../public/passages.js');
  const spoken = readable(course.transcript).map(p => ({ ...p, note: '' }));
  // sans vraie transcription, les chapitres suivent les notes importées
  const main = spoken.reduce((n, p) => n + p.text.length, 0) >= 80 ? spoken : notes.flatMap(n => readable(n.text).map(p => ({ ...p, t: null, note: n.id })));
  const extra = main === spoken ? notes.map(n => n.text).join('\n\n') : '';
  const src = main.map((p, i) => `[#${i + 1}] ${p.text}`).join('\n') + (extra ? '\n\nSUPPORTS ET NOTES (pour les termes seulement) :\n' + extra : '');
  const R = parseJSON(await runClaude(pT(src.slice(0, 250000), course)));
  const seen = new Set();
  const chapters = L(R.chapters).map(k => ({ at: parseInt(k && k.at, 10), title: clip(S(k && k.title), 90), gist: clip(S(k && k.gist), 300) }))
    .filter(k => k.title && main[k.at - 1] && !seen.has(k.at) && seen.add(k.at)).sort((x, y) => x.at - y.at).slice(0, 15)
    .map(({ at, title, gist }) => ({ title, gist, note: main[at - 1].note, t: main[at - 1].t, quote: quoteOf(main[at - 1].text) }));
  return { chapters, terms: L(R.terms), actions: L(R.actions).map(a => clip(S(a), 200)).filter(Boolean).slice(0, 2) };
}

/* ------------------------------ lecture des notes (PDF / photos) ------------------------------ */
const SLICE = 15, MAX_PAGES = 150, MAX_TEXT = 600000;   // pages lues à la fois par Claude, pages lues au plus, signes gardés d'un PDF tapé
/** Nombre de pages d'un PDF (0 si pdftotext, de poppler, ne le lit pas) et son texte s'il est tapé. */
async function typedText(buf) {
  const raw = await new Promise(done => {
    const child = execFile('pdftotext', ['-enc', 'UTF-8', '-', '-'], { maxBuffer: 64 * 1024 * 1024, timeout: 60000 }, (e, out) => done(e ? '' : out));
    child.stdin.on('error', () => {}); child.stdin.end(buf);
  });
  const pages = raw.split('\f').length - 1, count = re => (raw.match(re) || []).length, letters = count(/\p{L}/gu);
  // scanné, mal codé, ou avec de l'arabe (pdftotext en sépare souvent les lettres) : Claude lira les pages lui-même
  if (letters < pages * 200 || count(/\uFFFD/g) > letters / 50 || count(/\p{Script=Arabic}/gu) > letters / 200) return { pages, text: '' };
  // un paragraphe par bloc : les fins de ligne du PDF coupent les phrases
  return { pages, text: raw.replace(/\f/g, '\n\n').split(/\n\s*\n/).map(x => x.replace(/(\p{L})-\n(?=\p{Ll})/gu, '$1').replace(/\s+/g, ' ').trim()).filter(x => /\p{L}/u.test(x)).join('\n\n') };
}
/** Lit une note ou un support. Renvoie { text, cut } ; cut : la fin du document n'a pas été lue. */
async function extractNote(buf, ext, from, course, progress) {
  const { pages, text } = ext === 'pdf' ? await typedText(buf) : { pages: 0, text: '' };
  if (pages > SLICE && text) return { text: text.slice(0, MAX_TEXT), cut: text.length > MAX_TEXT };
  const file = 'note.' + ext, last = Math.min(pages, MAX_PAGES), out = [];
  for (let a = 1; a === 1 || a <= last; a += SLICE) {
    const b = Math.min(a + SLICE - 1, last), part = pages > SLICE;
    if (part) progress(`pages ${a} à ${b} sur ${pages}`);
    const prompt = `Le fichier ${file} (dans le dossier courant) contient ${from} (${ctx(course)}). Le document peut être manuscrit, scanné ou tapé, en français avec parfois de l'arabe.
${part ? `Lis seulement les pages ${a} à ${b} avec l'outil Read (paramètre pages : "${a}-${b}").` : `Lis-le en entier avec l'outil Read${ext === 'pdf' && !pages ? ' (si le PDF dépasse 15 pages, lis-le par tranches de 15 pages avec le paramètre pages)' : ''}.`}
Retranscris tout le contenu utile en texte clair et structuré (titres, listes), fidèle à l'original : ne résume pas, n'invente rien, garde les termes arabes ou techniques d'origine, décris brièvement les schémas importants entre crochets, et écris [illisible] pour ce qui ne se lit pas.
Réponds UNIQUEMENT par la transcription, sans commentaire.`;
    out.push((await runClaude(prompt, 15 * 60 * 1000, { [file]: buf })).trim());
  }
  const all = out.join('\n\n').trim();
  if (all.length < 20) throw new ClaudeError('Aucun texte lisible dans ce fichier.');
  return { text: all, cut: pages > MAX_PAGES };
}

/* ------------------------------ synthèse d'un module ------------------------------ */
const pM = (mo, subjectName, blocks, final) => 'Tu es un assistant pédagogique. Voici les cours déjà analysés d\'un MODULE de formation (matière : ' + (subjectName || 'non précisée') + ' ; module : ' + mo.name + '), dans l\'ordre. Rédige la synthèse d\'ensemble de ce module à partir d\'eux : elle sert à retrouver d\'un coup d\'œil tout ce qui a été vu jusqu\'ici. Écris en français, garde les termes arabes ou techniques d\'origine. N\'invente rien : appuie-toi uniquement sur les cours fournis, relie-les entre eux et signale les nuances ou les évolutions d\'un cours à l\'autre.\n' +
  (final ? 'Le module est CLÔTURÉ : tous les cours ont eu lieu. Rédige un bilan final dans "conclusion" et laisse "next" vide.' : 'Le module est EN COURS : d\'autres cours peuvent encore s\'ajouter. Dis dans "next" ce qui reste à approfondir ou à relier, et laisse "conclusion" vide.') + `

Réponds UNIQUEMENT par un objet JSON valide, sans texte autour :
{"overview":"synthèse du module en 3 à 5 paragraphes séparés par une ligne vide (\\n\\n) : fil conducteur, grandes idées, ce qui est acquis","progression":[{"course":"Cours n°1 — titre","gist":"ce que ce cours apporte, en 2 à 3 phrases, et son lien avec le précédent"}],"keyPoints":["10 à 20 points essentiels, cumulés sur tout le module"],"themes":[{"name":"fil rouge","text":"2 à 3 phrases : comment ce thème traverse plusieurs cours"}],"retain":["5 à 8 choses à absolument retenir"],"conclusion":"` + (final ? 'bilan final en 3 à 4 paragraphes : ce que le module a permis de comprendre, comment les cours s\'enchaînent, l\'essentiel à retenir' : '') + '","next":"' + (final ? '' : '2 à 3 paragraphes courts') + `"}
Mets entre doubles astérisques (**comme ceci**) les mots et notions essentiels (3 à 6 par paragraphe, 1 à 2 par point ou par phrase courte). Dans "conclusion" et "next", écris aussi en paragraphes séparés par une ligne vide.
Contraintes : "progression" contient exactement une entrée par cours, dans le même ordre ; 3 à 6 "themes".

COURS DU MODULE :
` + blocks;

async function summarizeModule(mo, subjectName, list, final) {
  const blocks = list.map(c => {
    const a = c.analysis, d = c.created ? ' (' + new Date(c.created).toLocaleDateString('fr-FR') + ')' : '';
    const head = 'COURS ' + (c.number ? 'n°' + c.number : '(sans numéro)') + ' — ' + c.title + d;
    return clip(head + '\nRésumé : ' + a.summary + '\nPoints clés :\n' + L(a.keyPoints).slice(0, 12).map(k => '- ' + k).join('\n') + '\nNotions : ' + L(a.concepts).slice(0, 15).map(k => k.name).join(', '), 4500);
  }).join('\n\n---\n\n');
  const R = parseJSON(await runClaude(pM(mo, subjectName, blocks, final)));
  const out = {
    overview: S(R.overview),
    progression: L(R.progression).map(p => ({ course: clip(S(p && p.course), 140), gist: S(p && p.gist) })).filter(p => p.gist),
    keyPoints: L(R.keyPoints).map(S).filter(Boolean),
    themes: L(R.themes).map(t => ({ name: clip(S(t && t.name), 80), text: S(t && t.text) })).filter(t => t.name && t.text),
    retain: L(R.retain).map(S).filter(Boolean),
    conclusion: S(R.conclusion), next: S(R.next)
  };
  if (!out.overview && !out.keyPoints.length) throw new ClaudeError('Synthèse vide, réessaie.');
  if (final && !out.conclusion) throw new ClaudeError('Bilan final vide, réessaie.');
  if (!final) out.conclusion = '';
  return out;
}

/* ------------------------------ examen d'un module ------------------------------ */
const pE = (mo, blocks, old, n) => `Tu es un assistant pédagogique. Voici les cours d'un module de formation (${mo.name}). Prépare un examen de ${n} questions à choix multiples qui vérifie la compréhension de TOUT le module : chaque cours est représenté, avec des questions faciles, moyennes et difficiles, et quelques questions qui relient plusieurs cours.
Appuie-toi uniquement sur ces cours, sans rien ajouter. Écris en français et garde les termes arabes ou techniques d'origine. Les mauvaises réponses doivent être plausibles, et la bonne réponse ne doit pas se reconnaître à sa longueur ni à sa place.
${old.length ? '\nQuestions déjà posées, à ne pas répéter :\n' + old.map(q => '- ' + q).join('\n') + '\n' : ''}
Réponds UNIQUEMENT par un objet JSON valide, sans texte autour :
{"exam":[{"q":"question","choices":["A","B","C","D"],"answer":0,"explain":"pourquoi, en une ou deux phrases","course":1,"chapter":2}]}
"answer" = index (0 à 3) de la bonne réponse ; "course" = numéro du cours ci-dessous ; "chapter" = numéro du chapitre de ce cours qui contient la réponse, 0 si tu ne sais pas.

COURS DU MODULE :
${blocks}`;
async function makeExam(mo, list, old) {
  const blocks = list.map((c, i) => clip(`COURS ${i + 1} — ${c.title}\nRésumé : ${c.analysis.summary}\nPoints clés :\n${c.analysis.keyPoints.map(k => '- ' + k).join('\n')}\nNotions :\n${c.analysis.concepts.map(k => '- ' + k.name + ' : ' + k.def).join('\n')}\nChapitres :\n${L(c.chapters).map((k, j) => `${j + 1}. ${k.title} : ${k.gist}`).join('\n')}`, 9000)).join('\n\n---\n\n');
  const R = parseJSON(await runClaude(pE(mo, blocks, old, Math.min(30, Math.max(10, list.length * 4)))));
  const exam = quizOf(R.exam).map(({ raw, ...q }) => {
    const c = list[parseInt(raw.course, 10) - 1], k = c && L(c.chapters)[parseInt(raw.chapter, 10) - 1];
    return { ...q, course: c ? c.id : '', chapter: k ? k.title : '' };
  });
  if (exam.length < 3) throw new ClaudeError('Examen vide, réessaie.');
  return exam;
}

/* ------------------------------ préparation du prochain cours ------------------------------ */
const pP = (mo, last, weak, doubts) => `Tu aides un élève à préparer son prochain cours (module : ${mo.name}). Appuie-toi uniquement sur les éléments ci-dessous, sans rien ajouter. N'exprime aucun avis religieux : pour toute question de fond, propose plutôt une question à poser au professeur. Écris en français, tutoie l'élève et garde les termes arabes.

Réponds UNIQUEMENT par un objet JSON valide, sans texte autour :
{"recap":"rappel du dernier cours en 5 à 8 phrases, réparties en 2 paragraphes séparés par une ligne vide (\\n\\n)","weak":[{"point":"notion fragile","help":"rappel en une ou deux phrases"}],"questions":["question précise à poser au professeur"]}
Contraintes : "weak" ne contient que des points tirés des erreurs et des passages pas compris, 6 au maximum, liste vide s'il n'y en a pas ; 3 à 6 questions, d'abord sur les passages pas compris, puis sur ce que le cours laisse ouvert.

DERNIER COURS : ${last.title}
Résumé : ${last.analysis.summary}
Points clés :
${last.analysis.keyPoints.map(k => '- ' + k).join('\n')}

ERREURS DE L'ÉLÈVE (fiches et examen) :
${weak.join('\n') || 'aucune'}

PASSAGES MARQUÉS « PAS COMPRIS » :
${doubts.join('\n') || 'aucun'}`;
async function prepare(mo, last, weak, doubts) {
  const R = parseJSON(await runClaude(pP(mo, last, weak, doubts)));
  const out = { recap: S(R.recap), weak: L(R.weak).map(w => ({ point: clip(S(w && w.point), 120), help: S(w && w.help) })).filter(w => w.point).slice(0, 8), questions: L(R.questions).map(S).filter(Boolean).slice(0, 8) };
  if (!out.recap) throw new ClaudeError('Préparation vide, réessaie.');
  return out;
}

/** Passages marqués pendant le cours, avec ce qui était dit à ce moment-là. */
async function markedPassages(course, kind) {
  const { readable, around, stamp } = await import('../public/passages.js');
  const list = readable(course.transcript);
  return L(course.marks).filter(k => k.kind === kind).map(k => ({ at: stamp(k.t), text: around(list, k.t) })).filter(k => k.text).map(k => `- [${k.at}] ${clip(k.text, 700)}`);
}

/* ------------------------------ nettoyage ------------------------------ */
const S = x => typeof x === 'string' ? x.trim() : (x == null ? '' : String(x).trim());
// Transcription sans ses repères de temps « [12:34] » (posés par public/passages.js).
const plain = t => String(t || '').replace(/^\[(?:\d+:)?\d{1,2}:\d{2}\][ \t]*/gm, '');
const L = x => Array.isArray(x) ? x : [];
// Questions à choix multiples valides ; « raw » garde la réponse de Claude pour les champs propres à chaque usage.
const quizOf = list => L(list).map(q => {
  q = q || {}; const choices = L(q.choices).map(S).slice(0, 6), answer = parseInt(q.answer, 10);
  return { q: S(q.q), choices, answer, explain: S(q.explain), raw: q };
}).filter(q => q.q && q.choices.length >= 2 && q.answer >= 0 && q.answer < q.choices.length);
const clip = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
function tree(n, d = 0) {
  n = n && typeof n === 'object' ? n : {};
  return { t: clip(S(n.t) || '…', 70), c: d >= 4 ? [] : L(n.c).slice(0, 9).map(k => tree(k, d + 1)) };
}
function chunkWords(text, n) { const w = text.split(/\s+/), out = []; for (let i = 0; i < w.length; i += n) out.push(w.slice(i, i + n).join(' ')); return out; }

// Réduit un texte trop long en notes détaillées, par tranches (garde le sens, pas les mots exacts).
async function reduceLong(text, course, label, progress) {
  if (text.split(/\s+/).length <= 6500) return text;
  const parts = chunkWords(text, 5000), out = [];
  for (let i = 0; i < parts.length; i++) { progress(`Lecture ${label} : partie ${i + 1} sur ${parts.length}…`); out.push(await runClaude(pNotes(parts[i], course))); }
  return out.join('\n\n');
}
async function analyze(course, knownNames, progress, notes = []) {
  const text = S(plain(course.transcript)), hasT = text.length >= 80;
  if (!hasT && !notes.length) throw new ClaudeError('Ajoute une transcription ou des notes lisibles pour lancer l’analyse.');
  const blocks = [];
  if (hasT) blocks.push('TRANSCRIPTION DU COURS (reconnaissance vocale) :\n' + await reduceLong(text, course, 'du cours', progress));
  for (const n of notes) blocks.push(`${n.title} (fichier « ${n.name} ») :\n` + await reduceLong(n.text, course, n.of, progress));
  const key = await markedPassages(course, 'key'), doubt = await markedPassages(course, 'doubt');
  if (key.length) blocks.push('PASSAGES MARQUÉS IMPORTANTS PAR L’ÉLÈVE (ils doivent figurer dans les points clés et les fiches) :\n' + key.join('\n'));
  if (doubt.length) blocks.push('PASSAGES QUE L’ÉLÈVE N’A PAS COMPRIS (explique-les plus clairement dans le résumé, sans rien inventer, et fais-en des fiches) :\n' + doubt.join('\n'));
  const fusion = notes.length > 0;
  const src = blocks.join('\n\n=====\n\n');
  progress('Résumé, points clés, fiches et quiz…');
  const A = parseJSON(await runClaude(pA(src, course, fusion)));
  progress('Mindmap et liens entre les notions…');
  const B = parseJSON(await runClaude(pB(src, course, knownNames.slice(0, 250), fusion)));
  const quiz = quizOf(A.quiz).map(({ raw, ...q }) => q);
  const concepts = L(B.concepts).map(k => {
    k = k || {};
    return { name: clip(S(k.name), 60), def: S(k.def), links: L(k.links).map(l => ({ to: clip(S(l && l.to), 60), rel: clip(S(l && l.rel), 30) })).filter(l => l.to) };
  }).filter(k => k.name);
  const analysis = { summary: S(A.summary), keyPoints: L(A.keyPoints).map(S).filter(Boolean), quiz, mindmap: tree(B.mindmap), concepts };
  if (!analysis.summary && !analysis.keyPoints.length) throw new ClaudeError('Résultat vide, réessaie.');
  const cards = L(A.flashcards).map(f => ({ q: S(f && f.q), a: S(f && f.a), box: 0, due: 0 })).filter(f => f.q && f.a);
  return { analysis, cards, title: clip(S(A.title), 80) };
}

module.exports = { runClaude, parseJSON, analyze, explore, makeExam, prepare, markedPassages, extractNote, summarizeModule, plain, testClaude, ClaudeError };
