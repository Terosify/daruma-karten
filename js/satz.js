// Japanische Sätze zerlegen und gebeugte Wörter auf ihre Grundform zurückführen.
import { hira, istKana } from './abgleich.js';

const U = 'うくぐすつぬぶむる', A = 'わかがさたなばまら', I = 'いきぎしちにびみり', E = 'えけげせてねべめれ', O = 'おこごそとのぼもろ';
const reihe = (r) => [...r].map((c, i) => [c, U[i]]);
const EIN = [['', 'る']];                                                          // 食べ|ます → 食べる
// Endung → was davor stehen muss und wozu es wird. Die längste Endung zuerst.
const STAMM = [...reihe(I), ...EIN], VERNEINT = [...reihe(A), ...EIN];
const REGELN = [
  ...['ませんでした', 'ましょう', 'ました', 'ません', 'まして', 'ます', 'たくなかった', 'たくない', 'たかった', 'たい', 'なさい', 'ながら', 'すぎる', 'すぎた', 'やすい', 'にくい', 'そう'].map((e) => [e, STAMM]),
  ...['なければ', 'なかった', 'なくて', 'ないで', 'ない', 'なきゃ', 'ずに', 'られる', 'れる', 'せる', 'させる'].map((e) => [e, VERNEINT]),
  ...['て', 'た', 'たら', 'たり', 'ちゃう', 'ちゃった'].map((e) => [e, [['い', 'く'], ['っ', 'う'], ['っ', 'つ'], ['っ', 'る'], ['し', 'す'], ...EIN]]),
  ...['で', 'だ', 'だら', 'だり', 'じゃう', 'じゃった'].map((e) => [e, [['い', 'ぐ'], ['ん', 'む'], ['ん', 'ぶ'], ['ん', 'ぬ']]]),
  ['ば', reihe(E)], ['', reihe(E)], ['る', reihe(E)], ['ろ', EIN], ['よう', EIN], ['う', reihe(O)],
  ...['くなかった', 'くない', 'くて', 'かった', 'く', 'ければ', 'さ', 'そう', 'すぎる'].map((e) => [e, [['', 'い']]]),
];
const BESONDERS = new Map(Object.entries({ 来: '来る', 行っ: '行く', いっ: 'いく', き: 'くる', こ: 'くる', し: 'する' }));
const NACH_STAMM = /^(て|た|たら|たり|ちゃう|ちゃった|ます|ました|ません|ませんでした|ましょう|まして|たい|たくない|たかった|なさい|ながら|すぎる|そう|ない|なかった|なくて|ないで|なければ|なきゃ|ずに|られる|させる|い|よう|れば)$/;

/** Mögliche Grundformen eines gebeugten Worts, einfache zuerst. */
export function grundformen(s, tiefe = 0) {
  const aus = new Set();
  for (const [a, g] of BESONDERS) if (s.startsWith(a) && NACH_STAMM.test(s.slice(a.length)) && !(a === '来' && s === '来る')) aus.add(g);
  for (const [e, paare] of REGELN) {
    if (!s.endsWith(e)) continue;
    const rest = s.slice(0, s.length - e.length);
    for (const [von, zu] of paare) if (rest.endsWith(von) && rest.length > von.length) aus.add(rest.slice(0, rest.length - von.length) + zu);
  }
  if (tiefe < 1) for (const x of [...aus]) for (const y of grundformen(x, tiefe + 1)) aus.add(y);
  aus.delete(s); return aus;
}

// Kleine Wörter, die im Satz helfen, aber keine eigene Karte brauchen.
const HELFER = new Set(('は が を に へ で と も の か ね よ な や ぞ わ さ し から まで より など だけ ば けど けれど けれども ので のに って では には とは でも ても じゃ じゃない '
  + 'だ だった だよ だね です でした ですか ですね でしょう だろう ます ました ません する します しました しています している してる した して しよう しましょう しない できる できます できた '
  + 'いる います いました いた いない いません ある あります ありました あった ありません てる てた ている ください くださいね くれ くれる くれた もらう あげる しまう しまった くる きた いく いった おく みる みた なる なった なります なりません いけません ございます なさい '
  + 'こと もの とき よう ように そう という んだ んです のです なの さん ちゃん くん たち さま っ お ご').split(' '));
const KANJI = /[一-龯々]/, KATA = /^[ァ-ヺー]+$/, kata = (c) => c !== undefined && KATA.test(c);

/** Zerlegt einen Satz in Wörter aus dem Wörterbuch. Je besser alles aufgeht, desto kleiner sind die Kosten. */
function zerlege(text, buch) {
  const s = text.normalize('NFKC').replace(/[^ぁ-ゖァ-ヺー々一-龯]+/g, '|'), n = s.length;
  const wert = Array(n + 1).fill(Infinity), her = Array(n + 1); wert[0] = 0;
  const kante = (i, j, k, w) => { if (wert[i] + k < wert[j]) { wert[j] = wert[i] + k; her[j] = [i, w]; } };
  for (let i = 0; i < n; i++) {
    if (s[i] === '|') { kante(i, i + 1, 0); continue; }
    kante(i, i + 1, 4);
    for (let j = i + 1; j <= Math.min(n, i + 14); j++) {
      const t = s.slice(i, j); if (t.endsWith('|')) break;
      if (HELFER.has(t)) { kante(i, j, t.length === 1 ? 1.5 : 1.3); continue; }
      const kana = istKana(t) && !KATA.test(t);
      if (kana && t.length < 2) continue;
      if (((kata(t[0]) && kata(s[i - 1])) || (kata(t.at(-1)) && kata(s[j]))) && !(t.length > 2 && buch.jp.has(t))) continue;   // ガチャガチャ nicht zerstückeln
      let w = buch.finde(t), k = kana ? (t.length < 3 ? 2.6 : 1.6) : 1.2;
      if (kana && w && !istKana(w.jp) && !w.id) w = null;                          // こえ allein ist nicht sicher 声
      if (!w && t.length > 1) {
        for (const g of grundformen(t)) {
          const x = buch.finde(g); if (!x || !/[うくぐすつぬぶむるい]$/.test(g)) continue;
          if (kana && (t.length < 3 || (!istKana(x.jp) && !x.id))) continue;
          w = x; k += 0.3; break;
        }
      }
      if (w) kante(i, j, k, w);
    }
  }
  const aus = [];
  for (let j = n; j > 0; j = her[j][0]) { const w = her[j][1]; if (w && !aus.includes(w)) aus.unshift(w); }
  return { woerter: aus, kosten: wert[n] };
}
/** Wörter eines Satzes, die eine Karte lohnen. */
export const woerterIm = (text, buch) => zerlege(text, buch).woerter;

const PAARE = ['つっ', 'やゃ', 'ゆゅ', 'よょ', 'ツッ', 'ヤャ', 'ユュ', 'ヨョ', 'ヘへ', 'ベべ', 'ペぺ', 'リり', 'ー一', 'カ力', 'ロ口', 'ニ二', 'エ工', 'タ夕', 'ト卜'];
/** Tauscht Zeichen, die Texterkennung gern verwechselt, wenn der Satz dadurch deutlich besser aufgeht. */
export function berichtigt(satz, buch) {
  let s = satz, k = zerlege(s, buch).kosten;
  for (let runde = 0; runde < 4; runde++) {
    let besser = null;
    [...s].forEach((c, i) => {
      const p = PAARE.find((x) => x.includes(c)); if (!p) return;
      const t = s.slice(0, i) + p.replace(c, '') + s.slice(i + 1), x = zerlege(t, buch).kosten; if (x <= k - 2) { k = x; besser = t; }
    });
    if (!besser) break; s = besser;
  }
  return s;
}

const ENDE = /[。！？!?」』…]$/;
/** Fügt umgebrochene Zeilen eines Absatzes zusammen und trennt an den Satzenden. */
export function saetze(zeilen) {
  const voll = Math.max(...zeilen.map((z) => z.length)), mitEnde = zeilen.some((z) => ENDE.test(z)), aus = [];
  let offen = '';
  for (const z of zeilen) {
    offen += z;
    if (mitEnde && !ENDE.test(z) && z.length >= 8 && z.length >= voll * 0.7) continue;
    aus.push(offen); offen = '';
  }
  if (offen) aus.push(offen);
  return aus.flatMap((z) => z.match(/[^。！？!?]+[。！？!?]*[」』]?/g) ?? []).map((z) => z.trim()).filter((z) => /[ぁ-ゖァ-ヺ一-龯]/.test(z));
}

/** Schreibt die Lesung eines Satzes so, wie man sie tippt: は, へ und を statt わ, え und お. */
export function schreibweise(satz, laut) {
  const a = [...hira(satz).replace(/[^ぁ-ゖー々一-龯]/g, '')], b = [...hira(laut)];
  const p = { わ: 'は', え: 'へ', お: 'を' };
  // Kana des Satzes müssen der Reihe nach in der Lesung stehen; dazwischen liegen die Lesungen der Kanji.
  const memo = new Map();
  const los = (i, j) => {
    if (i === a.length) return j === b.length ? [] : null;
    const k = i * 1000 + j; if (memo.has(k)) return memo.get(k);
    let r = null;
    if (KANJI.test(a[i])) { for (let l = 1; l <= 7 && j + l <= b.length && !r; l++) { const x = los(i + 1, j + l); if (x) r = [...b.slice(j, j + l), ...x]; } }
    else if (j < b.length && (a[i] === b[j] || p[b[j]] === a[i] || (b[j] === 'ー' && 'あいうえおー'.includes(a[i])) || (a[i] === 'う' && b[j] === 'お') || (a[i] === 'づ' && b[j] === 'ず') || (a[i] === 'ぢ' && b[j] === 'じ'))) { const x = los(i + 1, j + 1); if (x) r = [a[i], ...x]; }
    memo.set(k, r); return r;
  };
  return (los(0, 0) ?? b).join('');
}
