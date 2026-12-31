// Vokabeln aus Bildern: Texterkennung und Zuordnung, alles auf dem Gerät.
import { hatJapanisch, hira, istKana } from './abgleich.js';
import { berichtigt, saetze, woerterIm } from './satz.js';

const teil = (p) => new URL('../vendor/tesseract/' + p, import.meta.url).href;
let leser;
/** Text aus einem Bild (Canvas) lesen: {text, unsicher}. `melden(0..1)` nennt den Fortschritt. */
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
  const lies = async (c) => {
    const einmal = async () => (await w.recognize(c, {}, { text: true, blocks: true })).data;
    let d = await einmal(); if (ohneLesehilfen(c, d.blocks)) d = await einmal();
    return d.blocks ? sauber(d.blocks) : { text: d.text, unsicher: [], sicher: 0 };
  };
  const klein = kleiner(leinwand, 0.6), note = (r) => r.sicher - 3 * r.unsicher.length, erst = await lies(leinwand); if (note(erst) >= 91) return erst;
  const dann = await lies(klein); return note(dann) > note(erst) ? dann : erst;      // Sehr große Schrift auf einem Foto überfordert die Erkennung; kleiner gelingt es dann oft.
}
function kleiner(c, f) {
  const k = document.createElement('canvas'); k.width = Math.round(c.width * f); k.height = Math.round(c.height * f);
  const g = k.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, k.width, k.height); return k;
}
const zeilenVon = (bloecke) => (bloecke ?? []).flatMap((b) => b.paragraphs ?? []).flatMap((a) => a.lines ?? []);
/** Übermalt die kleinen Kana über den Kanji, weil sie die Erkennung stören. Sagt, ob es welche gab. */
function ohneLesehilfen(c, bloecke) {
  const g = c.getContext('2d'); let etwas = false;
  for (const { bbox: { x0, x1, y0, y1 }, text } of zeilenVon(bloecke)) {
    if (!/[一-龯々]/.test(text)) continue;
    const oben = Math.max(0, Math.round(y0 - (y1 - y0) * 0.4)), b = x1 - x0, h = Math.min(c.height, y1) - oben; if (b < 20 || h < 20) continue;
    const p = g.getImageData(x0, oben, b, h).data, baender = [];
    for (let y = 0, zu = 9; y < h; y++) {
      let n = 0; for (let x = 0; x < b && n < 2; x++) if (p[(y * b + x) * 4] < 110) n++;
      if (n < 2) { zu++; continue; }
      if (zu > 2) baender.push([y, y]); else baender.at(-1)[1] = y; zu = 0;
    }
    const hoch = (k) => k[1] - k[0] + 1, gross = Math.max(0, ...baender.map(hoch));
    baender.forEach((k, i) => {
      const n = baender[i + 1]; if (!n || hoch(n) < gross * 0.7 || hoch(k) > hoch(n) * 0.6 || hoch(k) < hoch(n) * 0.15 || n[0] - k[1] > hoch(n) * 0.5) return;
      g.fillStyle = '#fff'; g.fillRect(x0 - 4, oben + k[0] - 2, b + 8, hoch(k) + 4); etwas = true;
    });
  }
  return etwas;
}
/** Text ohne das, was die Erkennung in Zeichnungen hineinliest, dazu die Zeichen, bei denen sie sich nicht sicher war,
    und wie sicher sie sich bei den übrigen japanischen Zeichen im Mittel war (0 bis 100). */
function sauber(bloecke) {
  const abs = bloecke.flatMap((b) => b.paragraphs ?? []), alle = abs.flatMap((a) => a.lines), hoch = (z) => z.bbox.y1 - z.bbox.y0;
  // Kleine Kana über einer Zeile mit Kanji sind deren Lesung und kein eigenes Wort.
  const klein = (z) => /^[\sぁ-ゖァ-ヺー・.,。、'"-]+$/.test(z.text) && alle.some((d) => d !== z && /[一-龯々]/.test(d.text) && hoch(z) < hoch(d) * 0.65
    && d.bbox.y0 > z.bbox.y0 && d.bbox.y0 - z.bbox.y1 < hoch(d) * 0.6 && z.bbox.x0 < d.bbox.x1 && z.bbox.x1 > d.bbox.x0);
  const rest = (z) => { const t = z.text.replace(/[^ぁ-ゖァ-ヺ一-龯]/g, ''); return t.length === 1 && istKana(t) && !/\p{Ll}{3}/u.test(z.text); }, unsicher = [], werte = [];   // ein einzelnes Kana ist kein Wort
  const text = abs.map((a) => a.lines.filter((z) => (z.confidence >= 40 || /\p{Ll}{3}/u.test(z.text)) && !klein(z) && !rest(z)).map((z) => {
    let w = [...(z.words ?? [])], t = z.text.trim();
    for (; w.length > 1 && w.at(-1).confidence < 40 && w.slice(0, -1).some((x) => x.confidence > 80); w.pop()) if (t.endsWith(w.at(-1).text)) t = t.slice(0, -w.at(-1).text.length).trim();
    for (; w.length > 1 && w[0].confidence < 40 && /^[^ぁ-ゖァ-ヺ一-龯]+$/.test(w[0].text); w.shift()) if (t.startsWith(w[0].text)) t = t.slice(w[0].text.length).trim();
    for (const x of w) for (const c of x.symbols ?? []) if (/[ぁ-ヿ一-龯々]/.test(c.text)) werte.push(c.confidence);
    for (const x of w) if (x.confidence < 40) unsicher.push(x.text.replace(/[^ぁ-ゖァ-ヺー々一-龯]/g, ''));
    return t;
  }).join('\n')).filter(Boolean).join('\n\n');
  return { text, unsicher: unsicher.filter(Boolean), sicher: werte.reduce((s, x) => s + x, 0) / (werte.length || 1) };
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
  // Ein Screenshot hat fast überall dieselbe Papierfarbe, ein Foto nie. Nur Fotos brauchen den Ausgleich.
  let haupt = 0; for (let i = 2; i < 254; i++) haupt = Math.max(haupt, h[i - 2] + h[i - 1] + h[i] + h[i + 1] + h[i + 2]);
  const foto = haupt <= n * 0.35, k = 255 / Math.max(30, o - u), dunkel = summe / n < 110 && (!foto || dunklesPapier(p, c.width, c.height));      // heller Text auf dunklem Grund wird umgedreht
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = Math.max(0, Math.min(255, (p[i * 4] - u) * k)); w[i] = dunkel ? 255 - v : v; }
  const papier = foto && grund(w, c.width, c.height);
  if (foto) { const v = w.slice(), b = c.width; for (let i = b + 1; i < n - b - 1; i++) w[i] = (v[i - b - 1] + v[i - b] + v[i - b + 1] + v[i - 1] + v[i] + v[i + 1] + v[i + b - 1] + v[i + b] + v[i + b + 1]) / 9; }   // Bildrauschen
  for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i++) {
    p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = papier ? Math.max(0, Math.min(255, (w[i] / papier(x, y) - 0.3) / 0.5 * 255)) : w[i];
  }
  g.putImageData(d, 0, 0);
  return papier ? gerade(c) : c;
}

/** Radiert den dunklen Tisch weg, der bis zum Bildrand reicht, und dreht ein leicht schief fotografiertes Blatt gerade: beim richtigen Winkel trennen sich Zeilen und Lücken am schärfsten. */
function gerade(c) {
  const f = 500 / Math.max(c.width, c.height), k = document.createElement('canvas'), b = k.width = Math.round(c.width * f), h = k.height = Math.round(c.height * f), g = k.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, b, h);
  const bild = g.getImageData(0, 0, b, h), q = bild.data, px = [], tisch = new Uint8Array(b * h), weiter = [];
  const pruefe = (i) => { if (!tisch[i] && q[i * 4] < 170) { tisch[i] = 1; weiter.push(i); } };
  for (let x = 0; x < b; x++) { pruefe(x); pruefe((h - 1) * b + x); } for (let y = 0; y < h; y++) { pruefe(y * b); pruefe(y * b + b - 1); }
  while (weiter.length) { const i = weiter.pop(), x = i % b; if (x) pruefe(i - 1); if (x < b - 1) pruefe(i + 1); if (i >= b) pruefe(i - b); if (i < (h - 1) * b) pruefe(i + b); }
  if (tisch.reduce((s, x) => s + x, 0) > b * h * 0.02) {
    for (let i = 0; i < b * h; i++) { const x = i % b, nah = tisch[i] || (x && tisch[i - 1]) || (x < b - 1 && tisch[i + 1]) || tisch[i - b] || tisch[i + b]; q[i * 4 + 3] = nah ? 255 : 0; if (nah) q[i * 4] = q[i * 4 + 1] = q[i * 4 + 2] = 255; }
    g.putImageData(bild, 0, 0); c.getContext('2d').drawImage(k, 0, 0, c.width, c.height);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) if (q[(y * b + x) * 4] < 110) px.push(x - b / 2, y);
  const schaerfe = (grad) => {
    const t = Math.tan(grad * Math.PI / 180), z = new Float32Array(h + 200); let s = 0;
    for (let i = 0; i < px.length; i += 2) { const y = px[i + 1] - px[i] * t + 100, u = y | 0; if (u >= 0 && u < z.length - 1) { z[u] += 1 - (y - u); z[u + 1] += y - u; } }
    for (let i = 1; i < z.length; i++) s += (z[i] - z[i - 1]) ** 2; return s;
  };
  let winkel = 0, best = schaerfe(0) * 1.03;
  for (const schritt of [1, 0.25]) { const m = winkel; for (let i = -7; i <= 7; i++) { const a = m + i * schritt, s = schaerfe(a); if (s > best) { best = s; winkel = a; } } }
  if (!winkel) return c;
  const n = document.createElement('canvas'); n.width = c.width; n.height = c.height;
  const d = n.getContext('2d', { willReadFrequently: true }); d.fillStyle = '#fff'; d.fillRect(0, 0, n.width, n.height); d.imageSmoothingQuality = 'high';
  d.translate(n.width / 2, n.height / 2); d.rotate(-winkel * Math.PI / 180); d.drawImage(c, -c.width / 2, -c.height / 2);
  return n;
}
/** Heller Text auf dunklem Grund? Ein helles Blatt auf einem dunklen Tisch zählt nicht: Wo Text steht, ist die häufigere Helligkeit das Papier. */
function dunklesPapier(p, breit, hoch) {
  const g = Math.max(16, Math.round(breit / 36)), z = new Uint16Array(256); let hell = 0, dunkel = 0;
  for (let r = 0; r + g <= hoch; r += g) for (let s = 0; s + g <= breit; s += g) {
    z.fill(0); let m = 0; for (let y = r; y < r + g; y += 2) for (let x = s; x < s + g; x += 2) { z[p[(y * breit + x) * 4]]++; m++; }
    const teil = (q) => { let i = 0; for (let a = z[0]; a < m * q; a += z[++i]); return i; }, a = teil(0.04), e = teil(0.96), v = (teil(0.5) - a) / Math.max(1, e - a);
    if (e - a < 40 || (v > 0.25 && v < 0.75)) continue; if (v > 0.5) hell++; else dunkel++;
  }
  return dunkel > hell;
}
/** Helligkeit des Papiers an jeder Stelle, damit Schatten und schräges Licht nicht stören. */
function grund(w, breit, hoch) {
  const g = Math.max(16, Math.round(breit / 28)), sp = Math.ceil(breit / g), ze = Math.ceil(hoch / g), h = new Float32Array(sp * ze), zahl = new Uint16Array(26);
  for (let r = 0; r < ze; r++) for (let s = 0; s < sp; s++) {
    zahl.fill(0); let m = 0;
    for (let y = r * g; y < Math.min(hoch, r * g + g); y += 2) for (let x = s * g; x < Math.min(breit, s * g + g); x += 2) { zahl[w[y * breit + x] / 10 | 0]++; m++; }
    let b = 25; for (let z = 0; b > 0 && (z += zahl[b]) < m * 0.3; b--); h[r * sp + s] = b * 10 + 5;
  }
  const filter = (q, art) => q.map((_, i) => { const s = i % sp, r = i / sp | 0; let a = 0, m = 0; for (let y = Math.max(0, r - 1); y <= Math.min(ze - 1, r + 1); y++) for (let x = Math.max(0, s - 1); x <= Math.min(sp - 1, s + 1); x++) { const v = q[y * sp + x]; m++; a = art ? Math.max(a, v) : a + v; } return art ? a : a / m; });
  const f = filter(filter(filter(h, true), false), false), hell = Math.max(60, [...f].sort((a, b) => a - b)[f.length * 0.95 | 0] * 0.35);
  return (x, y) => {
    const a = Math.max(0, Math.min(sp - 1.001, x / g - 0.5)), b = Math.max(0, Math.min(ze - 1.001, y / g - 0.5)), s = a | 0, r = b | 0, t = a - s, z = b - r, s2 = Math.min(sp - 1, s + 1), r2 = Math.min(ze - 1, r + 1);
    return Math.max(hell, (f[r * sp + s] * (1 - t) + f[r * sp + s2] * t) * (1 - z) + (f[r2 * sp + s] * (1 - t) + f[r2 * sp + s2] * t) * z);
  };
}

const JA = 'ぁ-ゖァ-ヺー々一-龯';
const JAPANISCH = new RegExp(`[${JA}]+`, 'g');
const schlicht = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss')
  .replace(/^(der|die|das|ein|eine|sich) /, '').replace(/[^a-z ]/g, '').trim();

/** Zerlegt erkannten Text in Paare aus japanischem und deutschem Teil. */
export function paare(text, deutsch = () => true) {
  const zeilen = text.split('\n').map((z) => z.normalize('NFKC').replace(/[|_=~<>*•·«»\\]/g, ' ').trim()).filter(Boolean).map((z) => {
    const eng = z.replace(new RegExp(`(?<=[${JA}])\\s+(?=[${JA}])`, 'g'), '');
    const jp = eng.match(JAPANISCH) ?? [];
    const de = eng.replace(JAPANISCH, ' ').replace(/[^\p{Script=Latin}\s,;/()\-!?.]/gu, ' ').replace(/\s+/g, ' ').replace(/^[^\p{L}(]+|[^\p{L})!?]+$/gu, '').replace(/\(\s*\)/g, '').trim();
    // LEVEL, S oder eine Seitenzahl neben dem Satz ist keine Übersetzung.
    return { roh: z, zeile: eng, jp, de: (/\p{Ll}{2}/u.test(de) && /\p{L}{3}/u.test(de)) || (/\p{L}{2}/u.test(de) && (jp.length || /\p{Ll}/u.test(de)) && deutsch(de)) ? de : '' };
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
}

/** Bild eines Satzes: das des ersten Worts mit Bild, am liebsten aus dem Grundwortschatz. */
export const satzBild = (l) => (l.find((w) => w.p && /[一-龯]/.test(w.jp)) ?? l.find((w) => w.p))?.p;
/** Karte für einen Satz oder ein unbekanntes Wort; Übersetzung und Lesung kommen später dazu. */
export function satzKarte(satz, woerter) {
  const jp = satz.replace(/\s+/g, '').replace(/!/g, '！').replace(/\?/g, '？').replace(/,/g, '、').replace(/[「」『』]/g, '');
  return { satz: jp, jp: jp.replace(/[。！…、]+$/, ''), k: '', de: '', p: satzBild(woerter), sicher: true };
}

/** Macht aus erkanntem Text eine Liste zum Prüfen. */
export function vorschlaege(text, buch, unsicher = []) {
  const aus = [], da = new Set();
  const dazu = (v, an) => { const s = v.jp + '/' + v.k; if (v.jp && !da.has(s) && hatJapanisch(v.jp)) { da.add(s); aus.push({ ...v, an, sicher: v.sicher && !unsicher.some((u) => (v.satz ?? v.jp).includes(u)) }); } };
  // Reiner japanischer Text wird absatzweise gesammelt, weil Sätze über mehrere Zeilen gehen können.
  const teile = []; let absatz = [];
  const zu = () => { if (absatz.length) teile.push({ saetze: saetze(absatz) }); absatz = []; };
  for (const block of text.split(/\n\s*\n/)) {
    for (const p of paare(block, (d) => buch.de.has(schlicht(d)))) {
      const liste = (p.roh ?? '').split(/[\s、,・/]+/).filter((t) => hatJapanisch(t));                 // 犬 猫 鳥: mehrere Wörter in einer Zeile
      if (p.de) { zu(); teile.push(p); } else if (liste.length > 1 && !buch.finde(p.zeile) && liste.every((t) => t.length > 1 - /[一-龯]/.test(t) && buch.finde(t))) { zu(); teile.push({ saetze: liste, liste: true }); } else absatz.push(p.zeile);
    }
    zu();
  }
  const wenig = teile.reduce((n, t) => n + (t.liste ? 0 : t.saetze?.length ?? 0), 0) <= 3;
  for (const { jp, de, saetze: l } of teile) {
    if (de) {
      // Kanji und Lesung nebeneinander: 犬 いぬ Hund
      const [a, b] = jp;
      if (jp.length === 2 && !istKana(a) && istKana(b)) { const v = buch.zuordnen(a, de); dazu({ ...v, k: hira(b) }, true); }
      else dazu(buch.zuordnen(jp.reduce((x, y) => (y.length > x.length ? y : x)), de), true);
    } else for (const roh of l) {
      const z = berichtigt(roh, buch);
      const t = z.replace(/[^ぁ-ゖァ-ヺー々一-龯]/g, ''), e = t.length > 1 || /[一-龯]/.test(t) ? buch.finde(t) : null;
      if (e) { dazu({ jp: istKana(t) ? t : e.jp, k: e.k, de: e.de, p: e.p, sicher: true }, true); continue; }
      const w = woerterIm(z, buch);
      if (t.length > 1 && t.length <= 40 && (w.length || t.length > 2)) dazu(satzKarte(z, w), wenig);
      for (const x of w) dazu({ jp: x.jp, k: x.k, de: x.de, p: x.p, sicher: true }, wenig);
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
