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

async function runClaude(prompt, timeoutMs = 15 * 60 * 1000) {
  const base = ['-p', '--output-format', 'text'];
  if (CLAUDE_MODEL) base.push('--model', CLAUDE_MODEL);
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-'));
  try {
    let last = '';
    for (const args of [[...base, '--tools', ''], base]) { // 2e essai si la version ne connaît pas --tools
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
const pNotes = (txt, c) => `Voici un extrait de la transcription brute d'un cours (${ctx(c)}). Elle vient de la reconnaissance vocale : corrige mentalement les erreurs avec le contexte. Rédige des notes détaillées et fidèles sous forme de listes : définitions, noms propres, dates, références, exemples, arguments, avec leurs liens logiques. N'invente rien. Même langue que le cours (garde les termes arabes ou techniques d'origine).\n\nEXTRAIT :\n${txt}`;
const pA = (src, c) => `Tu es un assistant pédagogique. Voici la transcription brute d'un cours (${ctx(c)}). Elle vient de la reconnaissance vocale et peut contenir des erreurs (surtout sur les mots arabes et les noms propres) : corrige-les avec le contexte, sans rien inventer. Écris en français et garde les termes arabes ou techniques d'origine.

Réponds UNIQUEMENT par un objet JSON valide, sans texte autour, de cette forme :
{"title":"titre court du cours","summary":"résumé clair en 6 à 10 phrases","keyPoints":["6 à 12 points clés, une phrase chacun"],"flashcards":[{"q":"question précise","a":"réponse courte"}],"quiz":[{"q":"question","choices":["A","B","C","D"],"answer":0,"explain":"pourquoi, en une phrase"}]}
Contraintes : 12 à 25 flashcards qui couvrent tout le cours (définitions, distinctions, dates, causes, exemples) ; 5 à 8 questions de quiz avec 4 choix, "answer" = index (0 à 3) de la bonne réponse.

COURS :
${src}`;
const pB = (src, c, names) => `Tu es un assistant pédagogique. À partir de ce cours (${ctx(c)}), construis une carte mentale et un réseau de notions. Écris en français.

Réponds UNIQUEMENT par un objet JSON valide, sans texte autour :
{"mindmap":{"t":"sujet central","c":[{"t":"branche","c":[{"t":"sous-point","c":[]}]}]},"concepts":[{"name":"notion","def":"définition en une ou deux phrases","links":[{"to":"autre notion","rel":"relation en 1 à 3 mots (cause de, fait partie de, s'oppose à, exemple de...)"}]}]}
Contraintes : mindmap sur 3 niveaux au maximum, 4 à 7 branches, chaque texte de 1 à 8 mots ; 8 à 25 concepts, noms courts et canoniques ; chaque concept a 1 à 4 liens vers d'autres concepts du cours${names.length ? ' OU vers des notions déjà connues de mes autres cours.\nNotions déjà connues (réutilise EXACTEMENT ce nom quand c\'est la même notion, et crée des liens vers elles quand c\'est pertinent) : ' + names.join(' | ') : '.'}

COURS :
${src}`;

/* ------------------------------ nettoyage ------------------------------ */
const S = x => typeof x === 'string' ? x.trim() : (x == null ? '' : String(x).trim());
const L = x => Array.isArray(x) ? x : [];
const clip = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
function tree(n, d = 0) {
  n = n && typeof n === 'object' ? n : {};
  return { t: clip(S(n.t) || '…', 70), c: d >= 4 ? [] : L(n.c).slice(0, 9).map(k => tree(k, d + 1)) };
}
function chunkWords(text, n) { const w = text.split(/\s+/), out = []; for (let i = 0; i < w.length; i += n) out.push(w.slice(i, i + n).join(' ')); return out; }

async function analyze(course, knownNames, progress) {
  const text = S(course.transcript);
  if (text.length < 80) throw new ClaudeError('La transcription est trop courte pour être analysée.');
  let src = text;
  if (text.split(/\s+/).length > 6500) {
    const parts = chunkWords(text, 5000), notes = [];
    for (let i = 0; i < parts.length; i++) { progress(`Lecture du cours : partie ${i + 1} sur ${parts.length}…`); notes.push(await runClaude(pNotes(parts[i], course))); }
    src = notes.join('\n\n');
  }
  progress('Résumé, points clés, fiches et quiz…');
  const A = parseJSON(await runClaude(pA(src, course)));
  progress('Mindmap et liens entre les notions…');
  const B = parseJSON(await runClaude(pB(src, course, knownNames.slice(0, 250))));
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

module.exports = { analyze, ClaudeError };
