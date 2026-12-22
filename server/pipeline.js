'use strict';
// Analyse d'un cours par Claude, via le CLI `claude -p` (ton abonnement, aucune API payante).
const { spawn } = require('child_process');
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
const FUSION = `\nLe contenu ci-dessous réunit la TRANSCRIPTION du cours et des NOTES d'élèves (les miennes et celles de camarades, nommées). Fusionne-les : la transcription reste la référence ; complète-la avec ce que les notes apportent (définitions, exemples, précisions, schémas décrits) ; corrige les erreurs de reconnaissance vocale grâce aux notes ; quand deux sources se contredisent sur un point important (date, chiffre, définition), signale-le entre parenthèses en nommant l'élève, par exemple (selon les notes de Sara : …) ; quand une information ne vient que des notes d'un élève, mentionne-le. N'invente rien.\n`;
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

const pT = (src, c) => `Voici la transcription brute d'un cours (${ctx(c)}), faite par une reconnaissance vocale réglée sur le français : les termes arabes y sont souvent mal écrits. Relève les termes arabes ou techniques importants, y compris ceux que tu reconnais sous une forme déformée. N'invente aucun terme absent du cours.
${gloss(c)}
Réponds UNIQUEMENT par un objet JSON valide, sans texte autour :
{"terms":[{"fr":"translittération simple et lisible en lettres latines","ar":"écriture arabe, vide si le terme n'est pas arabe","def":"sens donné dans le cours, en une phrase courte","heard":["formes déformées, copiées EXACTEMENT de la transcription"],"sure":true}]}
Contraintes : 40 termes au maximum ; "sure" vaut false dès que tu hésites sur le mot, son écriture arabe ou son sens ; "heard" ne contient jamais un mot français courant, car il servira à corriger le texte ; pour un terme déjà dans le glossaire, reprends exactement sa translittération.

COURS :
${src}`;

/** Termes arabes ou techniques d'un cours, avec les formes sous lesquelles ils ont été transcrits. */
async function extractTerms(course, notes = []) {
  const src = [plain(course.transcript), ...notes.map(n => n.text)].filter(Boolean).join('\n\n').slice(0, 200000);
  return L(parseJSON(await runClaude(pT(src, course))).terms);
}

/* ------------------------------ lecture des notes (PDF / photos) ------------------------------ */
async function extractNote(buf, ext, author, course) {
  const file = 'note.' + ext;
  const prompt = `Le fichier ${file} (dans le dossier courant) contient des notes de cours (${ctx(course)}), écrites par ${author}. Elles peuvent être manuscrites, scannées ou tapées, en français avec parfois de l'arabe.
Lis-le en entier avec l'outil Read${ext === 'pdf' ? ' (si le PDF dépasse 15 pages, lis-le par tranches de 15 pages avec le paramètre pages)' : ''}.
Retranscris tout le contenu utile en texte clair et structuré (titres, listes), fidèle à l'original : ne résume pas, n'invente rien, garde les termes arabes ou techniques d'origine, décris brièvement les schémas importants entre crochets, et écris [illisible] pour ce qui ne se lit pas.
Réponds UNIQUEMENT par la transcription, sans commentaire.`;
  const out = (await runClaude(prompt, 15 * 60 * 1000, { [file]: buf })).trim();
  if (out.length < 20) throw new ClaudeError('Aucun texte lisible dans ce fichier.');
  return out.slice(0, 90000);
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

/* ------------------------------ nettoyage ------------------------------ */
const S = x => typeof x === 'string' ? x.trim() : (x == null ? '' : String(x).trim());
// Transcription sans ses repères de temps « [12:34] » (posés par public/passages.js).
const plain = t => String(t || '').replace(/^\[(?:\d+:)?\d{1,2}:\d{2}\][ \t]*/gm, '');
const L = x => Array.isArray(x) ? x : [];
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
  for (const n of notes) blocks.push(`NOTES DE ${n.author.toUpperCase()} (fichier « ${n.name} ») :\n` + await reduceLong(n.text, course, 'des notes de ' + n.author, progress));
  const fusion = notes.length > 0;
  const src = blocks.join('\n\n=====\n\n');
  progress('Résumé, points clés, fiches et quiz…');
  const A = parseJSON(await runClaude(pA(src, course, fusion)));
  progress('Mindmap et liens entre les notions…');
  const B = parseJSON(await runClaude(pB(src, course, knownNames.slice(0, 250), fusion)));
  const quiz = L(A.quiz).map(q => {
    q = q || {}; const choices = L(q.choices).map(S).slice(0, 6);
    return { q: S(q.q), choices, answer: Math.min(Math.max(0, parseInt(q.answer, 10) || 0), Math.max(0, choices.length - 1)), explain: S(q.explain) };
  }).filter(q => q.q && q.choices.length >= 2);
  const concepts = L(B.concepts).map(k => {
    k = k || {};
    return { name: clip(S(k.name), 60), def: S(k.def), links: L(k.links).map(l => ({ to: clip(S(l && l.to), 60), rel: clip(S(l && l.rel), 30) })).filter(l => l.to) };
  }).filter(k => k.name);
  const analysis = { summary: S(A.summary), keyPoints: L(A.keyPoints).map(S).filter(Boolean), quiz, mindmap: tree(B.mindmap), concepts };
  if (!analysis.summary && !analysis.keyPoints.length) throw new ClaudeError('Résultat vide, réessaie.');
  const cards = L(A.flashcards).map(f => ({ q: S(f && f.q), a: S(f && f.a), box: 0, due: 0 })).filter(f => f.q && f.a);
  return { analysis, cards, title: clip(S(A.title), 80) };
}

module.exports = { analyze, extractTerms, extractNote, summarizeModule, plain, testClaude, ClaudeError };
