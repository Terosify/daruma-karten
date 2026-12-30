/* Übersetzt Japanisch über Englisch ins Deutsche und bestimmt die Lesung, vollständig auf dem Gerät.
   Die Dateien kommen einmal von der eigenen Adresse der App und liegen danach im Speicher des Browsers. */
/* global importScripts */
const ORT = new URL('../', self.location.href), LAGER = 'daruma-teile-1';
// Name, Größe, SHA-256
const DATEIEN = {
  ja: ['uebersetzer-jaen.bin.gz', 32577435, 'ae56ffbb5556d8e4240b2f208a7c7a2449a4b627ac9d673981ed29eaadaab79d'],
  jaVokab: ['uebersetzer-jaen-vokab.spm.gz', 746616, '12d693f5055525d5cc1e133c8c1b8ed787c77b9bb797400d9a14382ac69c1236'],
  jaListe: ['uebersetzer-jaen-liste.bin.gz', 4819610, '438152f5ccd982edb43e88ef51305e3ae7c7b66ee5c20a8fa425e9f1822f9b9b'],
  de: ['uebersetzer-ende.bin.gz', 22992073, 'e3a74458faba3ab2752ed8355c5e3979f13395279c8fc1bd3f54a3c2316e4975'],
  deVokab: ['uebersetzer-ende-vokab.spm.gz', 413879, '3b2ddbfac73f994f151a8994447d6b3d41ab0d3435da56f79c233f34d03e45c2'],
};
const YOMI = [['chibi-yomi', 'chibi-yomi-int4.gguf'], ['chibi-yomi:words', 'chibi-yomi-words.tsv']];

const entpackt = (b) => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
async function datei([name, groesse, summe], melden) {
  const url = new URL('modelle/' + name, ORT).href, lager = await caches.open(LAGER).catch(() => null), da = await lager?.match(url);
  if (da) { melden(groesse); return entpackt(await da.arrayBuffer()); }
  const r = await fetch(url); if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const teile = []; let n = 0;
  for (const l = r.body.getReader(); ;) { const { done, value } = await l.read(); if (done) break; teile.push(value); melden(Math.min(groesse, n += value.length)); }
  const b = await new Blob(teile).arrayBuffer();
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
  if (h !== summe) throw new Error(`${name}: Prüfsumme stimmt nicht`);
  await lager?.put(url, new Response(b)).catch(() => {});                          // Speicher voll: dann gilt es nur bis zum Schließen
  return entpackt(b);
}

async function maschine() {
  const wasm = await (await fetch(new URL('vendor/bergamot/bergamot-translator-worker.wasm', ORT))).arrayBuffer();
  return new Promise((ja, nein) => {
    const NAMEN = { int8_prepare_a: 'int8PrepareAFallback', int8_prepare_b: 'int8PrepareBFallback', int8_prepare_b_from_transposed: 'int8PrepareBFromTransposedFallback',
      int8_prepare_b_from_quantized_transposed: 'int8PrepareBFromQuantizedTransposedFallback', int8_prepare_bias: 'int8PrepareBiasFallback',
      int8_multiply_and_add_bias: 'int8MultiplyAndAddBiasFallback', int8_select_columns_of_b: 'int8SelectColumnsOfBFallback' };
    const M = self.Module = {
      instantiateWasm: (info, an) => {
        WebAssembly.instantiate(wasm, { ...info, wasm_gemm: Object.fromEntries(Object.entries(NAMEN).map(([k, f]) => [k, (...a) => M.asm[f](...a)])) }).then(({ instance }) => an(instance)).catch(nein);
        return {};
      },
      onRuntimeInitialized: () => ja(M), onAbort: (e) => nein(new Error(String(e))), print: () => {}, printErr: () => {},
    };
    importScripts(new URL('vendor/bergamot/bergamot-translator-worker.js', ORT).href);
  });
}
const EINSTELLUNG = 'beam-size: 1\nnormalize: 1.0\nword-penalty: 0\ncpu-threads: 0\ngemm-precision: int8shiftAlphaAll\nskip-cost: true\nalignment: soft\nquiet: true\nquiet-translation: true\nmax-length-break: 128\nmini-batch-words: 1024\nworkspace: 128\nmax-length-factor: 2.0\n';

async function laden() {
  const summe = Object.values(DATEIEN).reduce((s, d) => s + d[1], 0) + 7e6, da = {};
  const melden = (k) => (n) => { da[k] = n; postMessage({ typ: 'anteil', p: Object.values(da).reduce((s, x) => s + x, 0) / summe }); };
  const lesung = (async () => {
    const [{ fetchModel, resolve }, { place }, { runtime }] = await Promise.all(['fetch', 'load', 'yomi'].map((n) => import(new URL(`vendor/chibi/js/${n}.mjs`, ORT).href)));
    const [modell, worte] = await Promise.all(YOMI.map(([n, f]) => fetchModel(n, { url: new URL('modelle/' + f, ORT).href, progress: (p) => melden(n)(p * resolve(n).file.size) })));
    const y = await runtime(); place(y, modell); const l = y.Reader.from_reserved(); l.set_dictionary(new TextDecoder().decode(worte)); return l;
  })();
  // Fällt eine Datei aus, laden die anderen noch zu Ende. Der nächste Versuch holt dann nur den Rest.
  const alles = await Promise.allSettled([maschine(), lesung, ...Object.entries(DATEIEN).map(([k, d]) => datei(d, melden(k)))]), aus = alles.find((x) => x.status === 'rejected');
  if (aus) throw aus.reason;
  const [M, leser, ...b] = alles.map((x) => x.value);
  const [ja, jaVokab, jaListe, de, deVokab] = b;
  const speicher = (x, aus) => { const m = new M.AlignedMemory(x.byteLength, aus); m.getByteArrayView().set(new Int8Array(x)); return m; };
  const modell = (m, v, l) => { const w = new M.AlignedMemoryList(); w.push_back(speicher(v, 64)); return new M.TranslationModel(EINSTELLUNG, speicher(m, 256), speicher(l, 64), w, null); };
  const dienst = new M.BlockingService({ cacheSize: 0 }), eins = modell(ja, jaVokab, jaListe), zwei = modell(de, deVokab, new ArrayBuffer(0));
  // Einzeln übersetzen: Mehrere Texte auf einmal färben aufeinander ab.
  const mit = (m, t) => {
    const ein = new M.VectorString(), o = new M.VectorResponseOptions(); ein.push_back(t); o.push_back({ alignment: false, html: false, qualityScores: false });
    const r = dienst.translate(m, ein, o), s = r.get(0).getTranslatedText(); r.delete(); ein.delete(); o.delete(); return s;
  };
  return { deutsch: (t) => { const e = mit(eins, t).trim(); return e && mit(zwei, e[0].toUpperCase() + e.slice(1)); }, lesen: (t) => { const x = JSON.parse(leser.read(t.normalize('NFKC'))); return x.error ? '' : x.reading; } };
}

let da;
self.onmessage = async ({ data: { id, texte } }) => {
  try {
    const m = await (da ??= laden().catch((e) => { da = null; throw e; }));
    postMessage({ typ: 'bereit' });
    if (texte) for (const [i, t] of texte.entries()) postMessage({ typ: 'text', id, i, de: m.deutsch(t), laut: m.lesen(t) });
    postMessage({ typ: 'fertig', id });
  } catch (e) { postMessage({ typ: 'fehler', id, text: String(e?.message ?? e) }); }
};
