// Vokabeln aus Bildern: Texterkennung und Zuordnung, alles auf dem Gerät.
import { hatJapanisch, hira, istKana } from './abgleich.js';

const teil = (p) => new URL('../vendor/tesseract/' + p, import.meta.url).href;
let leser;
/** Text aus einem Bild (Canvas) lesen. `melden(0..1)` nennt den Fortschritt. */
export async function textAus(leinwand, melden) {
  const { createWorker } = (await import('../vendor/tesseract/tesseract.esm.min.js')).default;
  leser ??= createWorker(['jpn', 'deu'], 1, {
    workerPath: teil('worker.min.js'), corePath: new URL('../vendor/tesseract', import.meta.url).href,
    langPath: new URL('../vendor/tesseract', import.meta.url).href, gzip: true,
    logger: (m) => { if (m.status === 'recognizing text') leser.melden?.(m.progress); }, errorHandler: () => {},
  }).catch((e) => { leser = null; throw e; });
  leser.melden = melden;
  const w = await leser;
  await w.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '200' });
  return (await w.recognize(leinwand)).data.text;
}

/** Bringt ein Foto auf gute Größe und hebt den Kontrast an. `a` = Ausschnitt {x,y,b,h} von 0 bis 1. */
export function vorbereiten(bild, a = { x: 0, y: 0, b: 1, h: 1 }) {
  const sx = a.x * bild.width, sy = a.y * bild.height, sb = a.b * bild.width, sh = a.h * bild.height;
  const f = Math.min(2.5, 1800 / sb, 2600 / sh);
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sb * f)); c.height = Math.max(1, Math.round(sh * f));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(bild, sx, sy, sb, sh, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data, h = new Uint32Array(256);
  for (let i = 0; i < p.length; i += 4) h[p[i] = (p[i] * 77 + p[i + 1] * 151 + p[i + 2] * 28) >> 8]++;
  const n = p.length / 4; let u = 0, o = 255;
  for (let s = 0; u < 255 && (s += h[u]) < n * 0.01; u++);
  for (let s = 0; o > 0 && (s += h[o]) < n * 0.05; o--);
  let summe = 0; for (let i = 0; i < 256; i++) summe += i * h[i];
  const dunkel = summe / n < 110, k = 255 / Math.max(30, o - u);      // heller Text auf dunklem Grund wird umgedreht
  for (let i = 0; i < p.length; i += 4) {
    let v = Math.max(0, Math.min(255, (p[i] - u) * k)); if (dunkel) v = 255 - v;
    p[i] = p[i + 1] = p[i + 2] = v;
  }
  g.putImageData(d, 0, 0);
  return c;
}

const JA = 'ぁ-ゖァ-ヺー々一-龯';
const JAPANISCH = new RegExp(`[${JA}]+`, 'g');
const schlicht = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss')
  .replace(/^(der|die|das|ein|eine|sich) /, '').replace(/[^a-z ]/g, '').trim();

/** Zerlegt erkannten Text in Paare aus japanischem und deutschem Teil. */
export function paare(text) {
  const zeilen = text.split('\n').map((z) => z.normalize('NFKC').replace(/[|_=~<>*•·«»\\]/g, ' ').trim()).filter(Boolean).map((z) => {
    const eng = z.replace(new RegExp(`(?<=[${JA}])\\s+(?=[${JA}])`, 'g'), '');
    const jp = eng.match(JAPANISCH) ?? [];
    const de = eng.replace(JAPANISCH, ' ').replace(/[^\p{Script=Latin}\s,;/()\-!?.]/gu, ' ').replace(/\s+/g, ' ').replace(/^[^\p{L}(]+|[^\p{L})!?]+$/gu, '').replace(/\(\s*\)/g, '').trim();
    return { jp, de: /\p{L}{2,}/u.test(de) ? de : '' };
  });
  const aus = [];
  for (let i = 0; i < zeilen.length; i++) {
    const z = zeilen[i], n = zeilen[i + 1];
    if (!z.jp.length) continue;
    if (z.de) { aus.push({ ...z }); continue; }
    if (n && !n.jp.length && n.de) { aus.push({ jp: z.jp, de: n.de }); i++; continue; }      // Übersetzung steht darunter
    aus.push({ ...z });
  }
  return aus;
}

const abstand = (a, b) => {
  let p = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q.push(Math.min(p[j - 1] + (a[i - 1] !== b[j - 1]), p[j] + 1, q[j - 1] + 1)); p = q; }
  return p[b.length];
};

/** Wörterbuch aus der TSV-Datei; der Grundwortschatz steht vorne und gewinnt. */
export class Buch {
  constructor(tsv, grund = []) {
    this.jp = new Map(); this.de = new Map(); this.max = 1;
    const dazu = (e, schl, deutsch) => {
      for (const s of schl) { if (!this.jp.has(s)) this.jp.set(s, e); this.max = Math.max(this.max, s.length); }
      for (const d of deutsch) { const k = schlicht(d); if (k) (this.de.get(k) ?? this.de.set(k, []).get(k)).push(e); }
    };
    for (const w of grund) dazu({ jp: w.jp, k: w.k, de: w.de, p: w.p, id: w.id }, [w.jp, w.k], [w.de]);
    for (const z of tsv.split('\n')) {
      const [kj, kn, de, nurKana] = z.split('\t'); if (!de) continue;
      const ka = kn.split('/'), ks = kj ? kj.split('/') : [], g = de.split('; ');
      const schon = this.jp.get(ks[0] ?? ka[0]);
      if (schon?.id && !schon.g && schon.k === hira(ka[0])) { schon.g = g; dazu(schon, [...ks, ...ka], g); continue; }
      dazu({ jp: nurKana || !ks.length ? ka[0] : ks[0], k: hira(ka[0]), de: g[0], g }, [...ks, ...ka], g);
    }
  }
  finde(jp) { return this.jp.get(jp) ?? this.jp.get(hira(jp)); }
  /** Bestes Wort zu einem Paar. `sicher` ist falsch, wenn du genauer hinsehen solltest. */
  zuordnen(jp, de) {
    // 犬いぬ: Wort und Lesung sind beim Erkennen zusammengerutscht.
    for (let i = 1; i < jp.length; i++) { const x = this.finde(jp.slice(0, i)); if (x && !istKana(jp.slice(0, i)) && hira(jp.slice(i)) === x.k) { jp = jp.slice(0, i); break; } }
    const e = this.finde(jp), teile = de.split(/[,;/]/).map((s) => s.trim()).filter(Boolean);
    const passt = teile.flatMap((d) => this.de.get(schlicht(d)) ?? []);
    const fremd = e && passt.length && !passt.includes(e) && passt[0].id;      // 大 neben „Hund“ war wohl 犬
    if (e && !fremd) {
      const g = teile.map((d) => [e.de, ...(e.g ?? [])].find((x) => schlicht(x) === schlicht(d)) ?? d);   // Umlaute aus dem Wörterbuch
      return { jp: istKana(jp) || jp === e.jp ? jp : e.jp, k: istKana(jp) ? hira(jp) : e.k, de: g.join(', ') || e.de, p: e.p, sicher: !de || passt.includes(e) };
    }
    let bester, wert = Infinity;
    for (const k of new Set(passt)) for (const s of [k.jp, k.k]) { const a = abstand(jp, s) / Math.max(jp.length, s.length); if (a < wert) { wert = a; bester = k; } }
    const g = (x) => teile.map((d) => [x.de, ...(x.g ?? [])].find((y) => schlicht(y) === schlicht(d)) ?? d).join(', ');
    if (bester && (wert <= 0.7 || passt[0].id)) { const x = wert <= 0.7 ? bester : passt[0]; return { jp: x.jp, k: x.k, de: g(x), p: x.p, sicher: false }; }
    return { jp, k: istKana(jp) ? hira(jp) : '', de, sicher: false };
  }
  /** Bekannte Wörter aus Fließtext heraussuchen, längste zuerst. */
  zerlegen(text) {
    const aus = [];
    for (let i = 0; i < text.length;) {
      let l = Math.min(this.max, text.length - i), e;
      for (; l > 1 && !(e = this.jp.get(text.slice(i, i + l))); l--);
      if (e && (/[一-龯ァ-ヺ]/.test(text.slice(i, i + l)))) aus.push(e);
      i += e ? l : 1;
    }
    return aus;
  }
}

/** Macht aus erkanntem Text eine Liste zum Prüfen. */
export function vorschlaege(text, buch) {
  const aus = [], da = new Set();
  const dazu = (v, an) => { const s = v.jp + '/' + v.k; if (v.jp && !da.has(s) && hatJapanisch(v.jp)) { da.add(s); aus.push({ ...v, an }); } };
  for (const { jp, de } of paare(text)) {
    if (de) {
      // Kanji und Lesung nebeneinander: 犬 いぬ Hund
      const [a, b] = jp;
      if (jp.length === 2 && !istKana(a) && istKana(b)) { const v = buch.zuordnen(a, de); dazu({ ...v, k: hira(b) }, true); }
      else dazu(buch.zuordnen(jp.reduce((x, y) => (y.length > x.length ? y : x)), de), true);
    } else for (const t of jp) {
      const e = buch.finde(t);
      if (e && t.length > 1) dazu({ jp: istKana(t) ? t : e.jp, k: e.k, de: e.de, p: e.p, sicher: true }, true);
      else for (const w of buch.zerlegen(t)) dazu({ jp: w.jp, k: w.k, de: w.de, p: w.p, sicher: true }, false);
    }
  }
  return aus.slice(0, 80);
}

/** Bildname zu einem deutschen Wort aus der großen Sammlung {name: [stichwörter, svg]}. */
export function bildZu(de, alle) {
  const w = schlicht(de.split(/[,;/(]/)[0]); if (w.length < 2) return null;
  let bester = null, wert = 0;
  for (const [n, [l]] of Object.entries(alle)) {
    const s = l.split(' ').map(schlicht);
    const p = s[0] === w && s.length < 12 ? 4 : s[0] === w ? 3 : s.includes(w) ? 2 : w.length > 4 && s.some((x) => x.length > 4 && (x === w + 'n' || x === w + 'en' || w === x + 'n')) ? 1.5 : 0;
    const q = p && p + 1 / s.length; if (q > wert) { wert = q; bester = n; }
  }
  return bester;
}
export function bilderSuche(q, alle, max = 60) {
  const w = schlicht(q); if (!w) return Object.keys(alle).slice(0, max);
  const t = [];
  for (const [n, [l]] of Object.entries(alle)) { const s = schlicht(l); const i = (' ' + s).indexOf(' ' + w); if (i >= 0) t.push([i, n]); else if (w.length > 3 && s.includes(w)) t.push([999, n]); }
  return t.sort((a, b) => a[0] - b[0]).slice(0, max).map((x) => x[1]);
}
