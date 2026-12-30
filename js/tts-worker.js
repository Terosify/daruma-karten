// Eingebaute japanische Stimme, vollständig auf dem Gerät.
import { fetchModel, resolve } from '../vendor/chibi/js/fetch.mjs';
import { place } from '../vendor/chibi/js/load.mjs';
import { runtime as leserLaufzeit } from '../vendor/chibi/js/yomi.mjs';
import { Speaker, runtime } from '../vendor/chibi/js/tts.mjs';
import { hira, nackt } from './abgleich.js';

const ort = (f) => new URL('../modelle/' + f, import.meta.url).href;
const TEILE = [['chibi-tts', 'chibi-tts-int4.gguf'], ['chibi-yomi', 'chibi-yomi-int4.gguf'], ['chibi-yomi:words', 'chibi-yomi-words.tsv']];
let sprecher, buchstaben;
async function laden() {
  const summe = TEILE.reduce((s, [n]) => s + resolve(n).file.size, 0), da = [0, 0, 0];
  const melden = () => postMessage({ typ: 'anteil', p: da.reduce((s, x) => s + x, 0) / summe });
  const [stimme, leser, worte] = await Promise.all(TEILE.map(async ([n, f], i) => {
    const g = resolve(n).file.size;
    const b = await fetchModel(n, { url: ort(f), progress: (p) => { da[i] = p * g; melden(); } });
    da[i] = g; melden(); return b;
  }));
  const [y, t] = await Promise.all([leserLaufzeit(), runtime()]);
  place(y, leser); const r = y.Reader.from_reserved(); r.set_dictionary(new TextDecoder().decode(worte));
  buchstaben = r; place(t, stimme); return new Speaker(t.Synthesizer.from_reserved(), r);
}
// Liest die Stimme einen Satz schon richtig, braucht sie keine Vorgabe: は und へ spricht sie dann als わ und え.
const klang = (s) => hira(nackt(s)).replace(/は/g, 'わ').replace(/へ/g, 'え').replace(/を/g, 'お').replace(/づ/g, 'ず').replace(/ぢ/g, 'じ');
const vorgabe = (jp, lesung) => { try { if (klang(JSON.parse(buchstaben.read(jp.normalize('NFKC'))).reading) === klang(lesung)) return []; } catch { /* dann mit Vorgabe */ } return [[jp, lesung]]; };
let gleich;
self.onmessage = async ({ data }) => {
  const { typ, id } = data;
  try {
    sprecher ??= await (gleich ??= laden().catch((e) => { gleich = null; throw e; }));
    if (typ === 'laden') postMessage({ typ: 'bereit' });
    if (typ === 'sprich') {
      const { audio, sampleRate } = sprecher.speak(data.jp, { voice: data.stimme, speed: data.tempo, words: data.satz ? vorgabe(data.jp, data.lesung) : [[data.jp, data.lesung]] });
      postMessage({ typ: 'ton', id, audio, sampleRate }, [audio.buffer]);
    }
  } catch (e) { postMessage({ typ: 'fehler', id, text: String(e?.message ?? e) }); }
};
