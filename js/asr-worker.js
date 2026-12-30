// Spracherkennung im Hintergrund, vollständig auf dem Gerät.
import { fetchModel } from '../vendor/chibi/js/fetch.mjs';
import { load } from '../vendor/chibi/js/asr.mjs';

let erkenner, ohr, lauf = 0;
const url = new URL('../modelle/chibi-asr-int8.gguf', import.meta.url).href;
const fassen = (u) => ({
  kana: u.map((x) => x.kana || '').join(''),
  texte: u.length === 1 ? (u[0].cands || []).slice(0, 6).map((c) => c[0]) : u.map((x) => x.text),
});

self.onmessage = async ({ data }) => {
  const { typ, id } = data;
  try {
    if (typ === 'laden') {
      if (!erkenner) erkenner = await load(await fetchModel('chibi-asr', { url, progress: (p) => postMessage({ typ: 'anteil', p }) }));
      postMessage({ typ: 'bereit' });
    } else if (typ === 'start') {
      ohr?.free(); ohr = erkenner.listen(0.6); lauf = id;
    } else if (typ === 'ton' && ohr && id === lauf) {
      const h = JSON.parse(ohr.push(data.ton));
      if (h.utterances.length) { ohr.free(); ohr = null; postMessage({ typ: 'gehoert', id, ...fassen(h.utterances) }); }
      else if (h.partial) postMessage({ typ: 'teil', id, text: h.partial });
    } else if (typ === 'ende' && ohr && id === lauf) {
      const u = JSON.parse(ohr.finish()).utterances; ohr.free(); ohr = null;
      postMessage({ typ: 'gehoert', id, ...fassen(u) });
    } else if (typ === 'weg' && ohr) { ohr.free(); ohr = null; }
  } catch (e) { postMessage({ typ: 'fehler', bei: typ, text: String(e?.message ?? e) }); }
};
