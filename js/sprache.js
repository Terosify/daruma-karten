// Zuhören, Vorlesen und Töne. Nichts davon verlässt das Gerät.
import { hatJapanisch, kata } from './abgleich.js';

/** Startet einen Hintergrund-Prozess, der die Sperre der Seite gegen fremde Server erbt. */
function arbeiter(datei) {
  const u = URL.createObjectURL(new Blob([`import ${JSON.stringify(new URL(datei, import.meta.url).href)};`], { type: 'text/javascript' }));
  return new Worker(u, { type: 'module' });
}

/** Ein Modell mit Ladezustand: 'fehlt' | 'laedt' | 'bereit' | 'fehler'. */
class Teil {
  constructor(datei) { this.datei = datei; this.zustand = 'fehlt'; this.anteil = 0; this.hoerer = new Set(); }
  melden() { for (const f of this.hoerer) f(this); }
  laden() {
    return (this.warten ??= new Promise((ja, nein) => {
      this.zustand = 'laedt'; this.anteil = 0; this.melden();
      this.w = arbeiter(this.datei);
      const aus = (text) => { this.zustand = 'fehler'; this.text = text; this.warten = null; this.w?.terminate(); this.w = null; this.melden(); nein(new Error(text)); };
      this.w.onerror = (e) => aus(e.message || 'Der Hintergrund-Prozess ließ sich nicht starten.');
      this.w.addEventListener('message', ({ data }) => {
        if (data.typ === 'anteil') { this.anteil = data.p; this.melden(); }
        if (data.typ === 'bereit') { this.zustand = 'bereit'; this.melden(); ja(); }
        if (data.typ === 'fehler' && this.zustand === 'laedt') aus(data.text);
      });
      this.w.postMessage({ typ: 'laden' });
    }));
  }
}
export const ohr = new Teil('./asr-worker.js');
export const mund = new Teil('./tts-worker.js');

// ---------- Zuhören ----------
let aktiv = null, nr = 0;
export const hoertZu = () => !!aktiv;

/**
 * Hört ein Wort lang zu. Rückgabe: {kana, texte}, oder null nach Abbruch.
 * `pegel(0..1)` und `teil(text)` melden zwischendurch.
 */
export async function hoeren({ pegel, teil, bereit, dauer = 7000 } = {}) {
  abbrechen(); still();
  const id = ++nr; let strom, ctx, uhr, fertig;
  const ende = new Promise((ja) => { fertig = ja; });
  const lauf = aktiv = { id, fertig, stopp: () => ohr.w?.postMessage({ typ: 'ende', id }) };
  const zu = ({ data }) => {
    if (data.typ === 'fehler') fertig({ fehler: data.text });
    if (data.id !== id) return;
    if (data.typ === 'teil') teil?.(data.text);
    if (data.typ === 'gehoert') fertig({ kana: data.kana, texte: data.texte });
  };
  try {
    [strom] = await Promise.all([
      navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } }),
      ohr.laden(),
    ]);
    if (aktiv !== lauf) return null;
    ctx = new AudioContext({ sampleRate: 16000 });
    await ctx.audioWorklet.addModule(new URL('./mikro-worklet.js', import.meta.url).href);
    if (aktiv !== lauf) return null;
    ohr.w.addEventListener('message', zu);
    ohr.w.postMessage({ typ: 'start', id });
    const knoten = new AudioWorkletNode(ctx, 'mikro', { numberOfOutputs: 0 });
    knoten.port.onmessage = ({ data }) => {
      const x = new Int16Array(data.length); let l = 0;
      for (let i = 0; i < x.length; i++) { const v = Math.max(-1, Math.min(1, data[i])); x[i] = v * 32767; l += v * v; }
      pegel?.(Math.min(1, Math.sqrt(l / x.length) * 7));
      ohr.w?.postMessage({ typ: 'ton', id, ton: x }, [x.buffer]);
    };
    ctx.createMediaStreamSource(strom).connect(knoten);
    bereit?.();
    uhr = setTimeout(lauf.stopp, dauer);
    return await ende;
  } finally {
    clearTimeout(uhr);
    strom?.getTracks().forEach((t) => t.stop());
    ohr.w?.removeEventListener('message', zu);
    if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
    if (aktiv === lauf) aktiv = null;
  }
}
export const fertigGesprochen = () => aktiv?.stopp();
export function abbrechen() {
  if (!aktiv) return;
  const a = aktiv; aktiv = null; ohr.w?.postMessage({ typ: 'weg' }); a.fertig(null);
}

// ---------- Vorlesen ----------
let aus, quelle, sprichNr = 0;
const tonCtx = () => { aus ??= new AudioContext(); if (aus.state === 'suspended') aus.resume().catch(() => {}); return aus; };
/** Beim ersten Tippen aufrufen, damit der Browser später Ton zulässt. */
export const tonFreigeben = () => { tonCtx(); if ('speechSynthesis' in window) speechSynthesis.getVoices(); };

/** Japanische Stimme des Handys, die ohne Internet spricht. */
export function handyStimme() {
  if (!('speechSynthesis' in window)) return null;
  const s = speechSynthesis.getVoices().filter((v) => /^ja([-_]|$)/i.test(v.lang) && v.localService);
  return s.find((v) => v.default) ?? s[0] ?? null;
}
export function still() {
  sprichNr++;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  try { quelle?.stop(); } catch { /* war schon zu Ende */ }
  quelle = null;
}
function mitHandy(wort, v, langsam) {
  return new Promise((ja, nein) => {
    const u = new SpeechSynthesisUtterance(wort.s ? wort.k : wort.jp);
    u.voice = v; u.lang = v.lang; u.rate = langsam ? 0.65 : 0.9;
    const uhr = setTimeout(() => { speechSynthesis.cancel(); nein(new Error('Die Handy-Stimme antwortet nicht.')); }, 2500);
    u.onstart = () => clearTimeout(uhr);
    u.onend = () => { clearTimeout(uhr); ja(); };
    u.onerror = (e) => { clearTimeout(uhr); (e.error === 'interrupted' || e.error === 'canceled') ? ja() : nein(new Error(e.error)); };
    speechSynthesis.speak(u);
  });
}
async function mitEingebauter(wort, stimme, langsam, id) {
  await mund.laden();
  if (id !== sprichNr) return;
  const { audio, sampleRate } = await new Promise((ja, nein) => {
    const f = ({ data }) => {
      if (data.id !== id) return;
      mund.w.removeEventListener('message', f); data.typ === 'ton' ? ja(data) : nein(new Error(data.text));
    };
    mund.w.addEventListener('message', f);
    mund.w.postMessage({ typ: 'sprich', id, jp: wort.jp, lesung: kata(wort.k.replace(/^(こんにち|こんばん)は$/, '$1わ')), satz: !!wort.eigen, stimme, tempo: langsam ? 0.7 : 0.95 });
  });
  if (id !== sprichNr) return;
  const c = tonCtx(), b = c.createBuffer(1, audio.length, sampleRate);
  b.copyToChannel(audio, 0);
  quelle = c.createBufferSource(); quelle.buffer = b; quelle.connect(c.destination);
  await new Promise((ja) => { quelle.onended = ja; quelle.start(); });
}
/** Liest ein Wort auf Japanisch vor: mit der Handy-Stimme, sonst mit der eingebauten. */
export async function vorlesen(wort, { stimme = 'auto', langsam = false } = {}) {
  if (!hatJapanisch(wort.jp)) return;
  still();
  const id = sprichNr, v = handyStimme();
  if (v && (stimme === 'auto' || stimme === 'handy')) {
    try { await mitHandy(wort, v, langsam); return; } catch { if (id !== sprichNr) return; }
  }
  await mitEingebauter(wort, stimme === 'yamato' ? 'yamato' : 'mio', langsam, id);
}

/** Kurzer Ton: hell für richtig, tief für falsch. */
export function klang(gut) {
  const c = tonCtx(), t = c.currentTime;
  for (const [i, f] of (gut ? [659, 988] : [262, 208]).entries()) {
    const o = c.createOscillator(), g = c.createGain(), a = t + i * 0.11;
    o.type = gut ? 'sine' : 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(0.16, a + 0.015); g.gain.exponentialRampToValueAtTime(0.001, a + 0.28);
    o.connect(g).connect(c.destination); o.start(a); o.stop(a + 0.3);
  }
}
