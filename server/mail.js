'use strict';
// Envoi des e-mails par la boîte que le compte principal a connectée (« Mon compte », onglet E-mails). Sans boîte connectée, rien n'est envoyé et l'appli marche comme avant.
//   <DATA_DIR>/mail.json   serveur, identifiant, mot de passe, expéditeur et adresse de l'appli (droits 600, jamais dans les sauvegardes ni renvoyé au navigateur)
// Client SMTP réduit à ce qui sert ici : connexion toujours chiffrée (port 465, ou STARTTLS), AUTH PLAIN ou LOGIN, un destinataire par message.
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const tls = require('tls');
const crypto = require('crypto');

const TIMEOUT = 20000, ADDRESS = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
/** Erreur à montrer telle quelle. */
class MailError extends Error {}

/* ------------------------------ message ------------------------------ */
const b64 = s => Buffer.from(s, 'utf8').toString('base64');
const oneLine = s => String(s).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
/** Texte d'en-tête, en morceaux de moins de 75 signes (RFC 2047). */
const encoded = s => { const all = [...oneLine(s)], out = []; for (let i = 0; i < all.length; i += 10) out.push('=?UTF-8?B?' + b64(all.slice(i, i + 10).join('')) + '?='); return out.join('\r\n '); };
const html = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** @param {{ to: string, subject: string, lines: string[], button?: [string, string] }} m   button : [libellé, adresse] */
function compose(from, { to, subject, lines, button }) {
  const mark = 'rihla-' + crypto.randomBytes(12).toString('hex'), wrap = s => b64(s).replace(/.{76}/g, '$&\r\n');
  const text = [...lines, ...(button ? [button[0] + ' : ' + button[1]] : [])].join('\n\n') + '\n';
  const page = `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f4f3fb;font-family:Arial,sans-serif;color:#24243a"><div style="max-width:520px;margin:auto;padding:28px;background:#fff;border-radius:16px"><p style="margin:0 0 20px;font-size:20px;font-weight:bold;color:#6b5cf0">Rihla</p>`
    + lines.map(l => `<p style="margin:0 0 14px;font-size:16px;line-height:1.5">${html(l)}</p>`).join('')
    + (button ? `<p style="margin:24px 0 14px"><a href="${html(button[1])}" style="display:inline-block;padding:13px 22px;border-radius:12px;background:#6b5cf0;color:#fff;font-size:16px;font-weight:bold;text-decoration:none">${html(button[0])}</a></p><p style="margin:0;font-size:13px;color:#6b6b80;word-break:break-all">${html(button[1])}</p>` : '') + '</div></body></html>';
  const part = (type, body) => `--${mark}\r\nContent-Type: text/${type}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(body)}\r\n`;
  return [`From: ${encoded('Rihla')} <${from}>`, `To: <${to}>`, 'Subject: ' + encoded(subject), 'Date: ' + new Date().toUTCString().replace('GMT', '+0000'), `Message-ID: <${crypto.randomUUID()}@${from.split('@')[1]}>`, 'MIME-Version: 1.0', `Content-Type: multipart/alternative; boundary="${mark}"`].join('\r\n')
    + '\r\n\r\n' + part('plain', text) + part('html', page) + `--${mark}--\r\n`;
}

/* ------------------------------ SMTP ------------------------------ */
const NO_ANSWER = c => `Le serveur d’envoi ${c.host} ne répond pas sur le port ${c.port}. Vérifie l’adresse. Certains hébergeurs bloquent ce port : essaie ${c.port === 465 ? 587 : 465}, ou demande-leur de l’ouvrir.`;
/** Envoie un message ; lève MailError si le serveur ne l'accepte pas. */
async function deliver(c, message) {
  if (!ADDRESS.test(message.to)) throw new MailError('L’adresse du destinataire n’est pas valable.');
  let socket, buffer = '', waiting = null, broken = null;
  const fail = e => { broken = broken || e; if (waiting) { waiting.ko(broken); waiting = null; } };
  const feed = () => { // une réponse se termine par une ligne « 250 texte » ; « 250-texte » annonce une suite
    const m = waiting && buffer.match(/^(?:\d{3}-.*\r?\n)*(\d{3})(?: .*)?\r?\n/); if (!m) return;
    buffer = buffer.slice(m[0].length); const { ok } = waiting; waiting = null; ok({ code: +m[1], text: m[0] });
  };
  const use = s => { socket = s; s.setEncoding('utf8'); s.on('data', d => { buffer += d; feed(); }); s.on('error', fail); s.on('close', () => fail(new Error('connexion fermée'))); };
  const answer = () => new Promise((ok, ko) => { if (broken) return ko(broken); waiting = { ok, ko }; feed(); });
  const say = async (line, expected, refusal) => {
    if (line) socket.write(line + '\r\n');
    const r = await answer(); if (Math.floor(r.code / 100) !== expected) throw new MailError(refusal + ' (' + oneLine(r.text).slice(0, 200) + ')');
    return r.text;
  };
  const secure = plain => tls.connect({ host: c.host, port: c.port, servername: net.isIP(c.host) ? undefined : c.host, ...(plain ? { socket: plain } : {}) });
  const timer = setTimeout(() => { fail(new Error('délai dépassé')); socket.destroy(); }, TIMEOUT);
  try {
    use(c.port === 465 ? secure() : net.connect(c.port, c.host));
    const refused = 'Le serveur d’envoi refuse la connexion', hello = 'EHLO ' + (/^[\w.-]+$/.test(os.hostname()) ? os.hostname() : 'localhost');
    await say('', 2, refused); let can = await say(hello, 2, refused);
    if (c.port !== 465) {
      await say('STARTTLS', 2, 'Ce serveur d’envoi n’accepte pas de connexion chiffrée sur ce port : essaie le port 465');
      // le reste passe par la connexion chiffrée ; ce qui serait arrivé en clair avant elle est ignoré
      const plain = socket; plain.removeAllListeners('data'); plain.removeAllListeners('close'); buffer = ''; use(secure(plain));
      can = await say(hello, 2, refused);
    }
    const bad = 'Identifiant ou mot de passe refusé par le serveur d’envoi. Pour Gmail, il faut un « mot de passe d’application »';
    if (/^250[ -]AUTH\b.*\bPLAIN\b/im.test(can)) await say('AUTH PLAIN ' + b64('\0' + c.user + '\0' + c.pass), 2, bad);
    else { await say('AUTH LOGIN', 3, bad); await say(b64(c.user), 3, bad); await say(b64(c.pass), 2, bad); }
    await say(`MAIL FROM:<${c.from}>`, 2, 'Le serveur d’envoi refuse l’adresse d’expéditeur');
    await say(`RCPT TO:<${message.to}>`, 2, 'Le serveur d’envoi refuse l’adresse du destinataire');
    await say('DATA', 3, 'Le serveur d’envoi refuse le message');
    await say(compose(c.from, message) + '.', 2, 'Le serveur d’envoi refuse le message');
    socket.write('QUIT\r\n');
  } catch (e) {
    if (e instanceof MailError) throw e;
    if (/CERT|SELF_SIGNED|ALTNAME|SSL/.test(e.code || '')) throw new MailError(`La connexion chiffrée avec ${c.host} n’est pas sûre ou le port ne convient pas (465 ou 587).`);
    throw new MailError(NO_ANSWER(c));
  } finally { clearTimeout(timer); socket.end(); setTimeout(() => socket.destroy(), 1000).unref(); }
}

/* ------------------------------ réglages et envois ------------------------------ */
module.exports = function createMail({ dataDir }) {
  const FILE = path.join(dataDir, 'mail.json');
  let conf = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : null;
  /** Ce que voit le navigateur : jamais le mot de passe. */
  const view = () => conf ? { on: true, host: conf.host, port: conf.port, user: conf.user, from: conf.from } : { on: false };

  /** Envoie, et renvoie 'sent', 'off' (aucune boîte connectée) ou un message d'erreur. L'adresse de l'appli vient du réglage, jamais de la requête : un visiteur ne peut pas la détourner. */
  async function send({ to, subject, lines, button }) {
    if (!conf) return 'off';
    try { await deliver(conf, { to, subject, lines, button: button && [button[0], conf.site + '/#/' + button[1]] }); return 'sent'; }
    catch (e) { console.error('E-mail non envoyé :', e.message); return e.message; }
  }

  /** Traite /api/mail : GET lire, POST connecter (un e-mail d'essai part vers « me » avant d'enregistrer), DELETE retirer. Renvoie [code HTTP, réponse]. */
  async function handle(method, body, me) {
    if (method === 'GET') return [200, view()];
    if (method === 'DELETE') { conf = null; fs.rmSync(FILE, { force: true }); return [200, view()]; }
    if (method !== 'POST') return [405, { error: 'Méthode non permise' }];
    const text = k => String(body[k] || '').trim().slice(0, 300), host = text('host').toLowerCase(), port = +body.port, user = text('user'), from = text('from') || user;
    const pass = host === 'smtp.gmail.com' ? text('pass').replace(/\s/g, '') : text('pass');   // Google affiche le sien avec des espaces
    if (!/^[a-z0-9.-]+$/.test(host) || !Number.isInteger(port) || port < 1 || port > 65535) return [400, { error: 'Serveur d’envoi ou port invalide.' }];
    if (!user || !pass) return [400, { error: 'L’identifiant et le mot de passe sont obligatoires.' }];
    if (!ADDRESS.test(from)) return [400, { error: 'L’adresse d’expéditeur n’est pas valable.' }];
    let site; try { site = new URL(body.site); } catch { /* refusé juste après */ }
    if (!site || !/^https?:$/.test(site.protocol)) return [400, { error: 'Adresse de l’appli invalide.' }];
    const next = { host, port, user, pass, from, site: site.origin };
    try { await deliver(next, { to: me, subject: 'Rihla peut envoyer des e-mails', lines: ['Ta boîte d’envoi est connectée.', 'Tes élèves recevront un e-mail à la création ou à la validation de leur compte.'], button: ['Ouvrir Rihla', next.site] }); }
    catch (e) { if (!(e instanceof MailError)) throw e; return [400, { error: e.message }]; }
    const tmp = FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(next), { mode: 0o600 }); fs.renameSync(tmp, FILE); conf = next;
    return [200, view()];
  }
  return { send, handle, get on() { return !!conf; } };
};
