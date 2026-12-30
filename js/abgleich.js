// Vergleicht Gesprochenes oder Getipptes mit dem gesuchten Wort. Alles rechnet auf dem Gerät.

export const hira = (s) => (s || '').normalize('NFKC')
  .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
export const kata = (s) => (s || '').replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 96));
export const istKana = (s) => /^[ぁ-ゖァ-ヺー・\s]+$/.test(s);
export const hatJapanisch = (s) => /[ぁ-ゖァ-ヺ一-龯々]/.test(s);
export const istKatakana = (s) => /^[ァ-ヺー・]+$/.test(s);

/** Japanischer Text ohne Satzzeichen, etwa um Sätze zu vergleichen. */
export const nackt = (s) => (s || '').replace(/[\s。、！？!?…]/g, '');
// Satzzeichen und Leerzeichen spielen keine Rolle.
const glatt = (s) => hira(s).toLowerCase().replace(/[\s。、.,！？!?「」『』・'’"~〜\-]/g, '');

const VOKAL = {
  a: 'あかさたなはまやらわがざだばぱゃぁ', i: 'いきしちにひみりぎじぢびぴぃ', u: 'うくすつぬふむゆるぐずづぶぷゅぅゔ',
  e: 'えけせてねへめれげぜでべぺぇ', o: 'おこそとのほもよろをごぞどぼぽょぉ',
};
const KONS = {
  k: 'かきくけこ', g: 'がぎぐげご', s: 'さしすせそ', z: 'ざじずぜぞ', t: 'たちつてと', d: 'だぢづでど', n: 'なにぬねの',
  h: 'はひふへほ', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ', m: 'まみむめも', r: 'らりるれろ', y: 'やゆよゃゅょ', w: 'わ',
};
const NACH = {};
for (const [v, z] of Object.entries(VOKAL)) for (const c of z) (NACH[c] ??= {}).v = v;
for (const [k, z] of Object.entries(KONS)) for (const c of z) (NACH[c] ??= {}).k = k;

/** Kana mit einheitlich geschriebenen langen Vokalen: こう, こー und こお werden gleich. */
export function lang(s) {
  let aus = '', v = '';
  for (const c of glatt(s)) {
    const eigen = NACH[c]?.v;
    if (v && (c === 'ー' || (c === 'う' && (v === 'o' || v === 'u')) || (c === 'い' && (v === 'e' || v === 'i'))
      || ('あいうえお'.includes(c) && eigen === v))) { aus += ':'; continue; }
    aus += c === 'を' ? 'お' : c === 'ぢ' ? 'じ' : c === 'づ' ? 'ず' : c;
    v = eigen ?? '';
  }
  return aus;
}

/** Klingen zwei Wörter gleich, etwa 橋 und 箸? Auch weitere gültige Lesungen zählen. */
export const klingtGleich = (a, b) => { const l = new Set(lesungen(a).map(lang)); return lesungen(b).some((x) => l.has(lang(x))); };

/** Kana als Lautfolge, damit ähnlich Klingendes nah beieinander liegt. */
function laute(s) {
  const o = [];
  for (const c of lang(s)) {
    if (c === ':') { if (o.length) o.push(o[o.length - 1]); continue; }
    if (c === 'っ') { o.push('q'); continue; }
    if (c === 'ん') { o.push('N'); continue; }
    const { k, v } = NACH[c] ?? {};
    if ('ゃゅょぁぃぅぇぉ'.includes(c)) o.pop();
    if (k) o.push(c === 'し' ? 'S' : c === 'ち' ? 'C' : c === 'つ' ? 'T' : c === 'じ' ? 'J' : k);
    if (v) o.push(v);
  }
  return o;
}
const NAH = ['kg', 'td', 'pbh', 'sz', 'nmN', 'ry', 'SCJ', 'sST', 'kp', 'tC', 'rd', 'zJ', 'hk', 'iu', 'eo', 'ao', 'ei'];
const tausch = (a, b) => (a === b ? 0 : NAH.some((s) => s.includes(a) && s.includes(b)) ? 0.5 : 1);
const fehlt = (x) => ('qaiueo'.includes(x) ? 0.6 : 0.8);
function abstand(a, b) {
  let p = [0];
  for (const y of b) p.push(p[p.length - 1] + fehlt(y));
  for (const x of a) {
    const q = [p[0] + fehlt(x)];
    b.forEach((y, j) => q.push(Math.min(p[j] + tausch(x, y), p[j + 1] + fehlt(x), q[j] + fehlt(y))));
    p = q;
  }
  return p[b.length] / Math.max(a.length, b.length, 1);
}

// „えっと、いぬです“ zählt wie „いぬ“.
const VOR = /^(えっと|えーと|ええと|あの|これは|それは|あれは)/;
const NACHSATZ = /(です|でした|だよ|だね|ですね|ですよ)$/;
function varianten(s) {
  const g = glatt(s), aus = new Set([g]);
  const k = g.replace(VOR, '').replace(NACHSATZ, '');
  if (k) aus.add(k);
  if (g.length % 2 === 0 && g.slice(0, g.length / 2) === g.slice(g.length / 2)) aus.add(g.slice(0, g.length / 2));
  return aus;
}

/** Fürs Kanji-Lesen zählt nur die Lesung: keine Synonyme und nicht die Schreibung selbst. */
export const nurLesung = (w) => ({ jp: w.k, k: w.k, a: w.l, r: w.r, schrift: w.b ? '' : glatt(w.jp), f: w.f });

const formen = (w) => (w._f ??= new Set([w.jp, w.k, ...(w.a ?? []), ...(w.g ?? [])].map(glatt)));
const lesungen = (w) => (w._l ??= [w.k, ...(w.a ?? []).filter(istKana)]);
const klang = (w) => (w._k ??= lesungen(w).map(laute));

/**
 * Gesprochenes prüfen. `gehoert` = {kana, texte}: Lesung und mögliche Schreibungen der Erkennung.
 * Richtig ist das Wort, wenn eine Schreibung oder die Lesung stimmt, oder wenn unter allen bekannten
 * Wörtern keines besser zu dem passt, was zu hören war.
 */
export function pruefeSprache(gehoert, wort, alle) {
  const texte = [gehoert.kana, ...(gehoert.texte ?? [])].filter(Boolean);
  if (!texte.length) return { leer: true };
  const f = formen(wort), l = new Set(lesungen(wort).map(lang));
  for (const t of texte) for (const v of varianten(t)) if (f.has(v) || (istKana(v) && l.has(lang(v)))) return { ok: true, genau: true };
  const h = [...varianten(gehoert.kana || '')].map(laute);
  const nah = (w) => Math.min(...klang(w).flatMap((k) => h.map((x) => abstand(x, k))));
  const d = nah(wort);
  // Typische Fehllesungen, etwa きゅうがつ für 九月, liegen nah am Richtigen und zählen trotzdem nicht.
  if (wort.f?.some((x) => h.some((y) => abstand(y, laute(x)) < d - 0.02))) return { ok: false, d };
  // Undeutlich gehört, aber die Erkennung kommt selbst auf das Wort: zählt, wenn auch der Klang ungefähr passt.
  if (wort.schrift && d <= 0.6 && texte.some((x) => varianten(x).has(wort.schrift))) return { ok: true, genau: true };
  if (d > 0.4) return { ok: false, d };
  for (const w of alle) if (w !== wort && nah(w) < d - 0.02) return { ok: false, d };
  return { ok: true, d };
}

/** Getipptes prüfen: Kanji, Kana oder Umschrift. Lange Vokale dürfen dort lax geschrieben sein. */
export function pruefeText(text, wort) {
  const f = formen(wort), l = new Set(lesungen(wort).map(lang));
  const r = new Set([...lesungen(wort).map(romaji), wort.r ?? ''].filter(Boolean).map(lax));
  for (const v of varianten(text)) {
    if (f.has(v) || (istKana(v) && l.has(lang(v)))) return { ok: true };
    if (/^[a-zāīūēō:]+$/.test(v) && r.has(lax(v))) return { ok: true };
  }
  return { ok: false };
}
const lax = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '')
  .replace(/ou|oo|oh(?![aiueo])/g, 'o').replace(/uu/g, 'u').replace(/aa/g, 'a').replace(/ii/g, 'i').replace(/ei|ee/g, 'e')
  .replace(/si/g, 'shi').replace(/ti/g, 'chi').replace(/tu/g, 'tsu').replace(/hu/g, 'fu').replace(/zi/g, 'ji')
  .replace(/m(?=[bp])/g, 'n').replace(/wo$/, 'o');

const ROM = { あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o', ん: 'n', を: 'o', わ: 'wa', し: 'shi', ち: 'chi', つ: 'tsu', ふ: 'fu', じ: 'ji', ぢ: 'ji', づ: 'zu', ゔ: 'vu' };
/** Umschrift nach Hepburn, lange Vokale ausgeschrieben. */
export function romaji(kana) {
  const z = [...hira(kana)]; let o = '', doppel = false;
  for (let i = 0; i < z.length; i++) {
    const c = z[i], n = z[i + 1];
    if (c === 'っ') { doppel = true; continue; }
    if (c === 'ー') { o += o.slice(-1); continue; }
    let s = ROM[c] ?? ((NACH[c]?.k ?? '') + (NACH[c]?.v ?? (/\s/.test(c) ? ' ' : c)));
    if (n && 'ゃゅょ'.includes(n)) { s = (/^(sh|ch|j)/.test(s) ? s.slice(0, -1) : s.slice(0, -1) + 'y') + NACH[n].v; i++; }
    else if (n && 'ぁぃぅぇぉ'.includes(n)) { s = s.replace(/[aiueo]$/, '') + NACH[n].v; i++; }
    if (doppel) { s = (s.startsWith('ch') ? 't' : s[0]) + s; doppel = false; }
    o += s;
  }
  return o;
}
