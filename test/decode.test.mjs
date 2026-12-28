// Tests du rééchantillonnage utilisé à l'import d'un fichier audio. Lancement : npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { Resampler } from '../public/decode.js';

const sine = (hz, rate, sec) => Float32Array.from({ length: rate * sec }, (_, i) => Math.sin(2 * Math.PI * hz * i / rate));
function run(rate, pcm, size) {
  const rs = new Resampler(rate), out = [];
  for (let i = 0; i < pcm.length; i += size) out.push(...rs.push(pcm.subarray(i, i + size)));
  return [...out, ...rs.end()];
}
const level = l => Math.sqrt(l.reduce((n, v) => n + v * v, 0) / l.length);

test('le son garde sa durée, son calage et son niveau, quelle que soit la fréquence', () => {
  for (const rate of [8000, 11025, 16000, 22050, 44100, 48000]) {
    const out = run(rate, sine(440, rate, 2), 1152), want = sine(440, 16000, 2);
    assert.ok(Math.abs(out.length - 32000) <= 1, rate + ' Hz : ' + out.length);
    for (let i = 200; i < 31800; i++) assert.ok(Math.abs(out[i] - want[i]) < .02, rate + ' Hz, échantillon ' + i);
  }
});

test('la taille des blocs ne change pas le résultat', () => {
  const pcm = sine(300, 44100, 1);
  assert.deepEqual(run(44100, pcm, 7), run(44100, pcm, 44100));
});

test('les aigus que 16 kHz ne peut pas porter sont retirés', () => {
  assert.ok(level(run(48000, sine(12000, 48000, 1), 1024).slice(200, -200)) < .01);
});
