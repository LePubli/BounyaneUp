const { _android } = require('playwright'), { spawn, execSync } = require('child_process'), fs = require('fs'), os = require('os');
const R = process.cwd(), D = fs.mkdtempSync(os.tmpdir() + '/data-'), PKG = 'fr.lepublicitaire.coursstudio', sh = c => { try { return execSync(c).toString() } catch (e) { return 'ECHEC ' + e.message } }, adb = c => sh('adb shell "' + c + '"'), wait = ms => new Promise(r => setTimeout(r, ms));
setTimeout(() => { console.log('TROP LONG'); process.exit(1) }, 400000);
(async () => {
  fs.writeFileSync(R + '/public/asr-worker.js', `onmessage=({data})=>{if(data.type==='load')postMessage({type:'ready',device:'wasm'});else setTimeout(()=>postMessage({type:'result',id:data.id,text:'Le professeur explique la patience et le contentement '+data.id}),20)}`);
  const srv = spawn('node', ['server/server.js'], { cwd: R, env: { ...process.env, PORT: 8000, DATA_DIR: D, HOME: D + '/home', APP_PASSWORD: 'essai', CLAUDE_BIN: 'node ' + R + '/test/fake-claude.js' } });
  await new Promise(r => srv.stdout.once('data', r));
  await wait(45000); sh('adb reverse tcp:8000 tcp:8000'); console.log(sh('adb install -g cours-studio.apk'));
  const [dev] = await _android.devices(); adb('am start -n ' + PKG + '/.MainActivity');
  const wv = await dev.webView({ pkg: PKG }), p = await wv.page(); p.on('console', m => m.type() === 'error' && console.log('CON', m.text())); p.on('pageerror', e => console.log('ERR', e.message));
  await p.waitForSelector('#login:not([hidden])', { timeout: 60000 });
  console.log(await p.evaluate(async () => { const r = await fetch('/api/signup', { method: 'POST', body: JSON.stringify({ name: 'Moi', email: 'moi@exemple.fr', password: 'motdepasse', code: 'essai' }) }); return [r.status, navigator.userAgent, isSecureContext, typeof AudioEncoder, JSON.stringify((Capacitor.PluginHeaders || []).map(x => x.name)), 'wakeLock' in navigator].join(' ') }));
  await p.reload(); await p.waitForSelector('.bn.plus');
  const recs = () => p.evaluate(async () => { const l = await (await fetch('/api/courses')).json(); return (l.courses || l).flatMap(c => (c.recordings || []).map(r => ({ c: c.id, ...r }))).sort((a, b) => b.created - a.created) });
  const shot = n => sh(`adb exec-out screencap -p > /tmp/e/${n}.png`);
  const guide = async first => { await p.click('.bn.plus'); await wait(600); if (first) { await p.fill('input[placeholder="ex. Qana’a"]', 'M'); await p.fill('input[placeholder="ex. Spiritualité"]', 'S') } await p.click('#modal button:has-text("Continuer")'); await wait(500) };
  const awake = () => { const d = adb('dumpsys window windows').split(/Window #\d+ /).find(w => w.includes(PKG + '/' + PKG)) || ''; return /\bfl=[^\n]*KEEP_SCREEN_ON/.test(d) + ' [' + (d.match(/fl=.*/)?.[0] || d.slice(0, 200)).slice(0, 160) + ']' };
  // micro ; le débogueur garde lui-même l'écran allumé, il est donc débranché pour lire l'état
  await wait(4000); await guide(true); console.log('MODALE', await p.evaluate(() => [document.querySelector('#modal')?.innerText, document.querySelector('#toast')?.textContent].join(' | ').replace(/\n/g, ' ').slice(0, 400)));
  await p.click('text=Cours en salle ou dictée'); await p.waitForSelector('#timer', { timeout: 15000 });
  await wait(9000); console.log('MICRO', await p.textContent('#audchip'));
  const at = await p.evaluate(() => { const b = document.querySelector('.endbtn'); b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return [(r.x + r.width / 2) * devicePixelRatio, (r.y + r.height / 2) * devicePixelRatio, innerHeight * devicePixelRatio] });
  const top = +(adb('dumpsys window windows').match(/statusBars[^\n]*frame=\[0,0\]\[\d+,(\d+)\]/)?.[1] || 0), sleep2 = n => new Promise(r => setTimeout(r, n));
  await dev.close(); await sleep2(3000); console.log('ECRAN pendant, sans débogueur', awake()); shot('micro');
  console.log('TAP', at, top, adb(`input tap ${at[0] | 0} ${(at[1] + top) | 0}`)); await sleep2(8000); console.log('ECRAN après, sans débogueur', awake()); shot('apres');
  const L = JSON.parse(fs.readdirSync(D + '/courses').map(f => fs.readFileSync(D + '/courses/' + f, 'utf8'))[0]); console.log(JSON.stringify(L.recordings)); process.exit(0);
  // envoi
  await p.goto('http://localhost:8000/#/'); await guide(false); await p.click('text=Fichier audio ou vidéo'); await wait(4000);
  console.log('SELECTEUR', adb('dumpsys activity activities').match(/topResumedActivity.*/)?.[0]); shot('selecteur'); adb('input keyevent 4'); await wait(1500);
  const t = Date.now(); await p.locator('#modal input[type=file]').setInputFiles('/tmp/e/son.m4a');
  let last = '', mem = 0; for (;;) { await wait(1500); const x = await p.evaluate(() => [document.querySelector('#impeta')?.textContent, document.querySelector('#toast:not([hidden])')?.textContent].join('|')); const k = x.replace(/[\d:]+/g, '#'); if (k !== last) { console.log(' ', ((Date.now() - t) / 1000 | 0) + 's', x); last = k } for (const m of adb('ps -A -o RSS,NAME').matchAll(/(\d+)\s+\S*sandboxed_process\S*/g)) mem = Math.max(mem, m[1] / 1024 | 0); if (Date.now() - t > 4000 && !await p.$('#impeta')) break }
  const r = (await recs())[0]; console.log('ENVOI', JSON.stringify(r), 'pic Mo', mem);
  // téléchargement
  await p.goto('http://localhost:8000/#/c/' + r.c + '/atelier'); const a = p.locator('a:has-text("Télécharger le son")').first(); await wait(5000); await a.evaluate(b => b.click()); await wait(1500); shot('telechargement'); await wait(6000);
  console.log('DOSSIER', adb('ls -la /sdcard/Download')); const got = adb('cat /sdcard/Download/*.ogg | md5sum'), want = sh(`md5sum < ${D}/audio/${r.c}/${r.id}.ogg`); console.log(got.trim(), want.trim(), got.slice(0, 32) === want.slice(0, 32) ? 'IDENTIQUE' : 'DIFFERENT');
  console.log('PAGE', p.url(), await p.locator('main').innerText().then(t => t.slice(0, 200).replace(/\n/g, ' '))); await p.goto('http://localhost:8000/#/'); await p.goto('http://localhost:8000/#/c/' + r.c + '/atelier'); await wait(1500);
  await p.locator('button:has-text("Exporter le texte")').first().evaluate(b => b.click()); await wait(300); console.log('TEXTE', await p.textContent('#toast'));
  process.exit(0);
})().catch(e => { console.log(e); sh('adb exec-out screencap -p > /tmp/e/erreur.png'); console.log(sh('adb logcat -d -t 150')); process.exit(1) });
