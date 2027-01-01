// Oberfläche: Start, Üben, Kanji, Hören, Wörter, Hinzufügen, Einstellungen.
import { hatJapanisch, hira, istKana, istKatakana, klingtGleich, nackt, nurLesung, pruefeSprache, pruefeText, romaji } from './abgleich.js';
import * as L from './lernen.js';
import { S, auffrischen, ersetzen, heuteTag, laden, leer, pruefen, sichern } from './speicher.js';
import { abbrechen, fertigGesprochen, handyStimme, hoeren, hoertZu, klang, mund, ohr, still, tonFreigeben, vorlesen } from './sprache.js';
import { MB, geladen, uebersetze } from './uebersetzer.js';
import * as Post from './postfach.js';
import { SY, darumaBild, landschaft } from './bilder.js';

const $ = (s, w = document) => w.querySelector(s);
const seite = $('#seite'), leiste = $('#leiste'), blatt = $('#blatt');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const mal = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;

let GRUND = [], THEMEN = [], BILDER = {}, ALLE = null, BUCH = null, KANJI = null, MEHR = null, woerter = [];
const heute = () => L.tagNr();
const holen = async (p, art = 'json') => { const r = await fetch(p); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r[art](); };
const alleBilder = async () => (ALLE ??= await holen('data/bilder-alle.json'));
const kanjiDaten = async () => (KANJI ??= await holen('data/kanji.json'));
const zeichenDaten = async (z) => (await kanjiDaten())[z] ?? ['', (MEHR ??= await holen('data/kanji-mehr.json'))[z]];
const buch = async () => (BUCH ??= new (await import('./lesen.js')).Buch(await holen('data/woerterbuch.tsv', 'text'), GRUND));
const sammeln = () => { woerter = [...S.eigene, ...GRUND]; };

const svg = (b) => `<svg viewBox="0 0 32 32" aria-hidden="true">${b}</svg>`;
const bildHtml = (w) => (w.bild ? `<img src="${esc(w.bild)}" alt="">` : BILDER[w.p] ? svg(BILDER[w.p]) : ALLE?.[w.p] ? svg(ALLE[w.p][1]) : '');
const bildOderLeer = (w) => bildHtml(w) || `<span class="leerbild">${SY.galerie}</span>`;

// ---------- Meldungen und Dialog ----------
let meldUhr;
function melde(text, knopf, tun, dauer = 5000) {
  const d = document.createElement('div'); d.append(Object.assign(document.createElement('span'), { textContent: text }));
  if (knopf) { const b = Object.assign(document.createElement('button'), { textContent: knopf }); b.onclick = () => { $('#meldung').replaceChildren(); tun(); }; d.append(b); }
  $('#meldung').replaceChildren(d); clearTimeout(meldUhr);
  if (dauer) meldUhr = setTimeout(() => $('#meldung').replaceChildren(), dauer);
}
function zeigeBlatt(html, an) {
  blatt.innerHTML = html; blatt.onclick = (e) => { if (e.target === blatt || e.target.closest('[data-zu]')) blatt.close(); };
  if (!blatt.open) blatt.showModal(); blatt.scrollTop = 0; an?.(blatt);
}
const frage = (titel, text, ja, art = '') => new Promise((fertig) => {
  zeigeBlatt(`<h2>${esc(titel)}</h2><p>${esc(text)}</p><div class="stapel"><button class="kn ${art}" id="ja">${esc(ja)}</button><button class="kn hell" data-zu>Abbrechen</button></div>`, (b) => {
    let ok = false; $('#ja', b).onclick = () => { ok = true; b.close(); }; b.addEventListener('close', () => fertig(ok), { once: true });
  });
});
const speichern = () => sichern().catch(() => melde('Der Lernstand ließ sich nicht speichern. Ist der Speicher voll?', null, null, 9000));

// ---------- Sprache einrichten ----------
let ohrDa = false, mundDa = false;
async function modelleDa() {
  try {
    const k = (await (await caches.open('chibi-runtime')).keys()).map((r) => r.url).join();
    ohrDa = k.includes('chibi-asr'); mundDa = k.includes('chibi-tts') && k.includes('chibi-yomi-int4');
  } catch { /* ohne Zwischenspeicher wird bei Bedarf geladen */ }
}
const kannHoeren = () => !!(navigator.mediaDevices?.getUserMedia && window.AudioWorkletNode && window.WebAssembly);
const brauchtMund = () => !handyStimme() && !mundDa && mund.zustand !== 'bereit';
const einrichtenNoetig = () => kannHoeren() && !ohrDa && ohr.zustand !== 'bereit';
async function einrichten() {
  const mitMund = brauchtMund();
  const zeigen = () => {
    const p = mitMund ? ohr.anteil * 0.75 + mund.anteil * 0.25 : ohr.anteil, k = $('#einricht');
    if (k) k.innerHTML = `<h2>Spracherkennung wird geladen</h2><div class="balken"><i style="width:${Math.round(p * 100)}%"></i></div><p class="klein">${Math.round(p * 100)} % – du kannst solange schon üben.</p>`;
    mikroZeigen();
  };
  ohr.hoerer.add(zeigen); mund.hoerer.add(zeigen); zeigen();
  try {
    await Promise.all([ohr.laden(), mitMund ? mund.laden() : null]); ohrDa = true; if (mitMund) mundDa = true;
    navigator.storage?.persist?.().catch(() => {});
    melde('Fertig. Du kannst jetzt sprechen, auch ohne Internet.', null, null, 3000);
  } catch (e) { console.error(e); melde('Das Laden hat nicht geklappt. Prüfe die Verbindung.', 'Nochmal', einrichten, 0); }
  finally { ohr.hoerer.delete(zeigen); mund.hoerer.delete(zeigen); if (ansicht === 'start') start(); mikroZeigen(); }
}
async function lies(w, langsam = false) {
  if (brauchtMund() && mund.zustand !== 'laedt') {
    melde('Die japanische Stimme wird einmalig geladen (10 MB) …', null, null, 0);
    mund.laden().catch(() => {}).then(() => { if (/wird einmalig geladen/.test($('#meldung').textContent)) $('#meldung').replaceChildren(); });
  }
  try { await vorlesen(w, { ...S.wahl, langsam: langsam || S.wahl.langsam }); if (mund.zustand === 'bereit') mundDa = true; } catch (e) { console.error(e); melde('Vorlesen klappt gerade nicht. Für die eingebaute Stimme brauchst du einmal Internet.'); }
}

// ---------- Start ----------
let ansicht = '', installieren = null;
const heutigerStapel = () => L.stapel(woerter, S.stand, { heute: heute(), neuProTag: S.wahl.neu, neuHeute: heuteTag().n, extra: heuteTag().e, aus: S.wahl.aus });
const geschafft = () => Object.values(S.stand).filter((e) => e.g === heute()).length;
function start() {
  const st = heutigerStapel(), neu = st.filter((w) => !S.stand[w.id]).length, alt = st.length - neu, ok = geschafft(), tag = heuteTag();
  const fertig = !st.length && ok > 0, folge = L.serie(S.tage, heute());
  const e = woerter.map((w) => S.stand[w.id]).filter((x) => x && !x.p);
  const gut = e.filter(L.sitzt).length, wackel = e.filter((x) => !L.sitzt(x) && x.s <= 1).length, mittel = e.length - gut - wackel, offen = woerter.length - woerter.filter((w) => S.stand[w.id]).length;
  const teile = [['neu', offen, 'light-dark(#c3cbd0,#4d5f69)'], ['am Anfang', wackel, 'var(--ro)'], ['wird besser', mittel, '#ffb020'], ['sitzt', gut, 'var(--gr)']];
  const schwer = woerter.filter((w) => L.schwierig(S.stand[w.id])).sort((a, b) => L.schwaeche(S.stand[b.id]) - L.schwaeche(S.stand[a.id])).slice(0, 5);
  const koennte = L.extraRunde(woerter, S.stand, heute()).length;
  const nochNeu = L.neueWoerter(woerter, S.stand, S.wahl.aus).length;
  seite.innerHTML = `<div class="kopf">${landschaft({ links: ok + tag.f > 0 || fertig, rechts: fertig, froh: fertig })}
    <div class="werte"><span class="wert" title="Tage in Folge">${svg(BILDER.fire)}<span>${folge}</span><span class="sr" style="font-size:15px;font-weight:800">${folge === 1 ? 'Tag' : 'Tage'}</span></span></div></div>
  <section class="heute"><h1>${st.length ? `Heute noch ${mal(st.length, 'Karte', 'Karten')}` : fertig ? 'Für heute geschafft!' : 'Heute ist nichts fällig'}</h1>
    <p class="sub">${st.length ? [neu && mal(neu, 'neues Wort', 'neue Wörter'), alt && `${alt} zum Wiederholen`].filter(Boolean).join(' und ') : fertig ? `${mal(ok, 'Wort sitzt', 'Wörter sitzen')} für heute. Der Daruma hat sein zweites Auge.` : 'Du kannst trotzdem weiterüben.'}</p>
    ${st.length ? `<div class="balken" role="img" aria-label="${ok} von ${ok + st.length} geschafft"><i style="width:${(100 * ok) / (ok + st.length)}%"></i></div><button class="kn" id="los">${ok ? 'Weiter üben' : 'Los geht’s'}</button>`
      : `<div class="stapel">${koennte ? `<button class="kn" id="schwach">Extra-Runde mit ${mal(koennte, 'Wort', 'Wörtern')}</button>` : ''}${nochNeu && S.wahl.neu ? `<button class="kn ${koennte ? 'hell' : ''}" id="mehr">${mal(Math.min(nochNeu, S.wahl.neu), 'neues Wort', 'neue Wörter')} dazunehmen</button>` : ''}</div>`}
  </section>
  ${einrichtenNoetig() ? `<div class="kasten" id="einricht"><h2>Zum Sprechen einrichten</h2><p>Einmalig ${brauchtMund() ? '40' : '30'} MB laden, am besten im WLAN. Danach versteht dich die App ohne Internet, und deine Stimme bleibt auf dem Handy.</p><button class="kn blau" id="einr">Spracherkennung laden</button></div>` : ''}
  ${POST.length ? `<div class="kasten"><h2>${mal(POST.length, 'Wort wartet', 'Wörter warten')} auf dich</h2><p>Du hast ${POST.length === 1 ? 'es' : 'sie'} dir in Daruma Lesen gemerkt.</p><button class="kn blau" id="post">Ansehen</button></div>` : ''}
  ${installieren ? `<div class="kasten"><h2>Als App installieren</h2><p>Dann liegt der Daruma auf deinem Startbildschirm und öffnet ohne Browserleiste.</p><button class="kn blau" id="inst">Installieren</button></div>` : ''}
  ${lernplan()}
  <section class="block"><h2>Dein Wortschatz</h2><div class="anteile" aria-hidden="true">${teile.map(([, n, c]) => (n ? `<i style="flex:${n};background:${c}"></i>` : '')).join('')}</div>
    <div class="zahlen">${teile.map(([t, n, c]) => `<div style="--c:${c}"><b>${n}</b><span>${t}</span></div>`).join('')}</div></section>
  ${schwer.length ? `<section class="block"><h2>Damit tust du dich schwer</h2><div>${schwer.map(zeile).join('')}</div></section>` : ''}`;
  const an = (id, f) => { const b = $('#' + id); if (b) b.onclick = f; };
  an('los', () => gehe('ueben')); an('einr', einrichten); an('post', postZeigen); an('plan', () => { filter = 'plan'; suche = ''; gehe('woerter'); });
  an('schwach', () => { tag.e = [...new Set([...(tag.e ?? []), ...L.extraRunde(woerter, S.stand, heute()).map((w) => w.id)])]; speichern(); gehe('ueben'); });
  an('mehr', () => { tag.n -= Math.min(nochNeu, S.wahl.neu); speichern(); gehe('ueben'); });
  an('inst', async () => { installieren.prompt(); await installieren.userChoice; installieren = null; start(); });
  if (ohr.zustand === 'laedt') { const k = $('#einricht'); if (k) k.innerHTML = '<h2>Spracherkennung wird geladen</h2>'; }
}

function lernplan() {
  const { l, jetzt } = L.etappen(GRUND, S.stand, S.wahl.aus), naechste = L.neueWoerter(woerter, S.stand, S.wahl.aus);
  if (!jetzt) return '<section class="block"><h2>Dein Lernplan</h2><p>Du hast alle Wörter aus dem Plan begonnen. Jetzt geht es ums Behalten.</p></section>';
  const tage = S.wahl.neu ? Math.ceil(naechste.length / S.wahl.neu) : 0, dauer = tage > 60 ? `${Math.round(tage / 30)} Monaten` : tage > 13 ? `${Math.round(tage / 7)} Wochen` : mal(tage, 'Tag', 'Tagen');
  return `<section class="block"><h2>Dein Lernplan</h2><p class="etappe"><b>Etappe ${jetzt.nr} von ${l.length}</b><span>${jetzt.da} von ${jetzt.w.length} Wörtern begonnen</span></p>
  <div class="balken" role="img" aria-label="${jetzt.da} von ${jetzt.w.length}"><i style="width:${(100 * jetzt.da) / jetzt.w.length}%"></i></div>
  <p class="klein sub">Die wichtigsten Wörter kommen zuerst.${tage ? ` Mit ${mal(S.wahl.neu, 'neuem Wort', 'neuen Wörtern')} am Tag hast du in etwa ${dauer} alle ${GRUND.length} einmal gelernt.` : ''}</p>
  <div class="gleich"><span>Als Nächstes</span>${naechste.slice(0, 5).map((w) => `<button class="b" data-wort="${esc(w.id)}" aria-label="${esc(w.de)}">${bildOderLeer(w)}</button>`).join('')}</div><button class="kn hell" id="plan">Ganzen Plan ansehen</button></section>`;
}

// ---------- Üben ----------
// U.m: 'ueben' (Deutsch → Japanisch), 'kanji' oder 'hoeren'. Die beiden Zusatzmodi haben einen eigenen
// Lernstand und zählen weder zum Tagesziel noch zu den Tagen in Folge. U.k steht kurz für den Kanji-Modus.
let U = null;
const uebStand = () => (U.m === 'ueben' ? S.stand : S[U.m]);
function ueben() { runde(heutigerStapel(), 'ueben'); }
function runde(st, m) {
  U = { m, k: m === 'kanji', rest: st, jetzt: null, ok: 0, hakte: 0, gesamt: st.length, phase: '' };
  document.body.classList.add('uebt');
  if (m !== 'hoeren' && ohrDa && ohr.zustand === 'fehlt') ohr.laden().then(mikroZeigen, () => {});
  if (ALLE === null && S.eigene.some((w) => w.p && !BILDER[w.p])) alleBilder().catch(() => {});
  naechste();
}
function naechste() {
  if (!U.rest.length) return ende();
  U.jetzt = U.rest.shift(); U.phase = 'frage'; U.neu = !uebStand()[U.jetzt.id]; U.gehoert = ''; U.geschaut = false;
  const w = U.jetzt, l = [...w.jp].length;
  const jp = w.jp !== w.k && istKatakana(w.jp) && S.wahl.ruby ? `<ruby>${esc(w.jp)}<rt>${esc(w.k)}</rt></ruby>` : esc(w.jp);
  seite.innerHTML = `<div class="ueben"><div class="oben"><button class="rund" id="raus" aria-label="Üben beenden">${SY.zu}</button><div class="balken" role="img" aria-label="${U.ok} von ${U.gesamt} geschafft"><i style="width:${(100 * U.ok) / U.gesamt}%"></i></div><b title="Karten im Stapel">${U.rest.length + 1}</b></div>
  <div class="buehne"><div class="karte" id="karte">
    ${U.m === 'hoeren' ? hoerVorn(w) : U.k ? kanjiVorn(w, l) : `<button class="seite vorn" id="vorn" aria-label="${esc(w.de)}${w.h ? ', ' + esc(w.h) : ''}. Karte umdrehen">${U.neu ? '<span class="marke">Neues Wort</span>' : ''}${bildHtml(w) ? `<span class="bild">${bildHtml(w)}</span>` : ''}<span class="de" lang="de">${esc(w.de)}</span>${w.h ? `<span class="sub">${esc(w.h)}</span>` : ''}</button>`}
    <div class="seite hinten${U.k ? ' kz' : ''}${l > 22 ? ' lang' : ''}" id="hinten" inert>${bildHtml(w) ? `<span class="bild">${bildHtml(w)}</span>` : ''}<span class="sub">${esc(w.de)}</span><span class="jp" lang="ja" style="${groesse(l)}">${jp}</span>
      ${nackt(w.jp) !== w.k && !istKatakana(w.jp) ? `<span class="lesung" lang="ja">${esc(w.k)}</span>` : ''}${S.wahl.umschrift && !(w.eigen && l > 8) ? `<span class="romaji">${esc(w.r ?? romaji(w.k))}</span>` : ''}${U.k ? kanjiTeile(w) : hoeflich(w)}
      <button class="hoer" id="nochmal">${SY.ton} Anhören</button></div></div></div>
  <div class="unten" id="unten"></div></div>`;
  $('#raus').onclick = () => gehe(U.m === 'ueben' ? 'start' : U.m);
  if (U.m !== 'hoeren') $(U.k ? '#um' : '#vorn').onclick = () => { if (U.phase === 'frage' && !hoertZu()) falsch('umgedreht'); };
  if ($('#wink')) $('#wink').onclick = () => { U.geschaut = true; $('#wink').outerHTML = wink(w); };
  $('#nochmal').onclick = () => lies(w);
  griffe();
  if (U.m === 'hoeren') return hoerStart(w);
  if (S.wahl.autoMikro && ohr.zustand === 'bereit') sprechen();
}
const groesse = (l) => `--g:min(${l <= 3 ? 76 : l <= 5 ? 58 : l <= 7 ? 44 : l <= 10 ? 34 : l <= 22 ? 30 : 25}px, ${(74 / Math.min(l, 10)).toFixed(1)}vw)`;   // ab 11 Zeichen mehrzeilig
const hoeflich = (w) => (w.m ? `<span class="sub">höflich: <span lang="ja">${esc(w.m)}</span></span>` : '');
const kenneKnopf = () => (U.neu ? '<button class="leise" id="kenne">Kenne ich schon</button>' : '');
function kenneAn() {
  if (!U.neu) return;
  $('#kenne').onclick = () => {
    const w = U.jetzt, u = U, st = uebStand(); abbrechen(); still(); st[w.id] = L.bekannt(heute()); speichern();
    const schon = new Set([w.id, ...U.rest.map((x) => x.id)]), n = u.m !== 'ueben' ? null : L.neueWoerter(woerter, S.stand, S.wahl.aus).find((x) => !schon.has(x.id));
    if (n) U.rest.push(n); else U.gesamt--;
    melde(`„${u.k ? w.jp : w.de}“ kommt erst in zwei bis drei Wochen zur Kontrolle.`, 'Rückgängig', () => { delete st[w.id]; speichern(); if (U !== u) return neuZeichnen(); if (n) U.rest = U.rest.filter((x) => x !== n); else U.gesamt++; { if (U.phase === 'frage') U.rest.unshift(U.jetzt); U.rest.unshift(w); naechste(); } });
    if (!U.gesamt) return gehe(U.m === 'ueben' ? 'start' : U.m);
    naechste();
  };
}
function griffe(hinweis = '') {
  const k = kannHoeren();
  $('#unten').className = 'unten';
  if (U.m === 'hoeren') {
    $('#unten').innerHTML = `<p class="hinweis" id="hinweis" aria-live="polite">Welches Bild passt?</p><div class="zwei"><button class="kn hell" id="langsam">${SY.ton} Langsam</button><button class="kn hell" id="drehen">${SY.drehen} Weiß ich nicht</button></div>${kenneKnopf()}`;
    $('#langsam').onclick = () => { tonFreigeben(); lies(U.jetzt, true); }; $('#drehen').onclick = () => falsch('umgedreht'); kenneAn(); return;
  }
  $('#unten').innerHTML = `<p class="hinweis" id="hinweis" aria-live="polite">${hinweis || (U.k ? 'Wie liest man das?' : 'Wie heißt das auf Japanisch?')}</p>
  <div class="griffe"><button class="griff" id="tippen"><i>${SY.tasten}</i>Tippen</button>
  ${k ? `<button class="griff haupt" id="mikro"><i>${SY.mikro}</i><span>Sprechen</span></button>` : '<span></span>'}
  <button class="griff" id="drehen"><i>${SY.drehen}</i>Umdrehen</button></div>
  ${kenneKnopf()}`;
  $('#tippen').onclick = tippen; $('#drehen').onclick = () => { abbrechen(); falsch('umgedreht'); };
  if (k) $('#mikro').onclick = () => (hoertZu() ? fertigGesprochen() : sprechen());
  kenneAn();
  mikroZeigen();
}
function mikroZeigen() {
  const m = $('#mikro'); if (!m) return;
  const l = ohr.zustand === 'laedt' && !hoertZu();
  m.classList.toggle('laedt', l); m.style.setProperty('--a', l ? ohr.anteil : 1);
  if (!hoertZu()) $('span', m).textContent = l && ohr.anteil < 1 ? `Lädt ${Math.round(ohr.anteil * 100)} %` : 'Sprechen';
}
async function sprechen() {
  tonFreigeben();
  if (ohr.zustand === 'laedt' && !ohrDa) return melde('Die Spracherkennung lädt noch. Du kannst solange tippen oder umdrehen.');
  if (!ohrDa && ohr.zustand !== 'bereit') {
    if (await frage('Spracherkennung laden?', `Einmalig ${brauchtMund() ? '40' : '30'} MB, am besten im WLAN. Danach geht es ohne Internet, und deine Stimme bleibt auf dem Handy.`, 'Jetzt laden', 'blau')) einrichten();
    return;
  }
  const w = U.jetzt, m = $('#mikro'), h = $('#hinweis');
  m.classList.add('hoert'); $('span', m).textContent = 'Moment …'; h.textContent = '';
  const zurueck = (t) => { if (U?.jetzt === w && U.phase === 'frage' && $('#unten')) griffe(t); };
  try {
    const g = await hoeren({
      bereit: () => { if (m.isConnected) { $('span', m).textContent = 'Fertig'; h.innerHTML = '<b>Sprich jetzt</b>'; } },
      pegel: (p) => m.style.setProperty('--p', p.toFixed(2)),
      teil: (t) => { if (h.isConnected) { h.textContent = t; h.lang = 'ja'; } },
    });
    if (U?.jetzt !== w || U.phase !== 'frage') return;
    if (!g) return zurueck();
    if (g.fehler) { console.error(g.fehler); return zurueck('Die Erkennung hat gestockt. Versuch es noch einmal.'); }
    const r = U.k ? pruefeSprache(g, nurLesung(w), woerter.filter((x) => x !== w)) : pruefeSprache(g, w, woerter);
    if (r.leer) return zurueck('Ich habe nichts gehört. Tippe aufs Mikrofon und versuch es noch einmal.');
    U.gehoert = r.genau ? '' : g.texte[0] || g.kana;
    r.ok ? richtig('gesprochen') : falsch('gesprochen');
  } catch (e) {
    console.error(e);
    zurueck(e.name === 'NotAllowedError' ? 'Das Mikrofon ist gesperrt. Erlaube es in Chrome über das Symbol neben der Adresse.'
      : e.name === 'NotFoundError' ? 'Ich finde kein Mikrofon.' : 'Das Mikrofon ließ sich nicht starten.');
  }
}
function tippen() {
  abbrechen(); tonFreigeben();
  $('#unten').innerHTML = `<form class="stapel" id="tf"><label class="feld" for="tipp">${U.k ? 'Lesung in Kana oder lateinischer Schrift' : 'Auf Japanisch, in Kana, Kanji oder lateinischer Schrift'}</label><div class="tippfeld"><input type="text" id="tipp" lang="ja" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done"><button class="kn">Prüfen</button></div></form><button class="leise" id="weg">Doch sprechen</button>`;
  $('#tipp').focus(); $('#weg').onclick = () => griffe();
  $('#tf').onsubmit = (e) => { e.preventDefault(); const t = $('#tipp').value.trim(); if (!t) return; if (U.k && L.zeichenIn(t).length) return melde('Tippe die Lesung, nicht die Kanji.', null, null, 2200); if (U.k) $('#meldung').replaceChildren(); $('#tipp').blur(); U.gehoert = t; pruefeText(t, U.k ? nurLesung(U.jetzt) : U.jetzt).ok ? (U.gehoert = '', richtig('getippt')) : falsch('getippt'); };
}
/** Trägt das Ergebnis ein und merkt sich den alten Stand, damit man es zurücknehmen kann. */
function eintragen(ok) {
  const id = U.jetzt.id, st = uebStand(), t = U.m === 'ueben' ? heuteTag() : null;
  U.vor ??= { e: st[id] && { ...st[id] }, t: { ...t } };
  if (U.vor.e) st[id] = { ...U.vor.e }; else delete st[id];
  if (t) Object.assign(t, U.vor.t);
  if (ok !== null) { if (t) { if (!st[id]) t.n++; t[ok ? 'r' : 'f']++; } st[id] = ok && U.geschaut ? L.werteMitBild(st[id], heute()) : L.werte(st[id], ok, heute()); }
  speichern();
}
function drehen(gut) {
  const k = $('#karte'); k.classList.remove('gut', 'schlecht'); void k.offsetWidth; k.classList.add('um', gut ? 'gut' : 'schlecht');
  $('#vorn').inert = true; $('#hinten').inert = false; navigator.vibrate?.(gut ? 30 : [40, 60, 40]);
}
function richtig(wie) {
  U.phase = 'richtig'; U.wie = wie; eintragen(true); drehen(true); if (S.wahl.toene) klang(true); if (S.wahl.vorlesen && U.m !== 'hoeren') setTimeout(() => U?.phase === 'richtig' && lies(U.jetzt), 350);
  const e = uebStand()[U.jetzt.id], in_ = e.d - heute();
  urteil(true, ['Richtig!', 'Stimmt!', 'Sehr gut!', 'Genau!'][Math.floor(Math.random() * 4)], `${U.geschaut ? 'Mit Bild gewusst. ' : ''}Kommt ${in_ === 1 ? 'morgen' : `in ${in_} Tagen`} wieder.${U.gehoert ? ` Verstanden: „${U.gehoert}“` : ''}`, 'Doch nicht gewusst', () => falsch('doch'));
}
function falsch(wie) {
  U.phase = 'falsch'; U.wie = wie; tonFreigeben(); eintragen(false); drehen(false); if (S.wahl.toene) klang(false);
  const w = U.jetzt; setTimeout(() => U?.jetzt === w && U.phase === 'falsch' && lies(w), S.wahl.toene ? 480 : 150);
  const t = wie === 'umgedreht' ? 'Die Karte kommt gleich noch einmal.' : wie === 'doch' ? 'Die Karte kommt gleich noch einmal.' : `${{ getippt: 'Getippt', gewaehlt: 'Gewählt' }[wie] ?? 'Verstanden'}: „${U.gehoert}“. Die Karte kommt gleich noch einmal.`;
  urteil(false, wie === 'umgedreht' || wie === 'doch' ? 'Merk es dir' : 'Leider falsch', t, wie === 'umgedreht' ? 'Versehen, zurückdrehen' : wie === 'gewaehlt' ? '' : 'Ich lag richtig',
    () => { still(); if (wie !== 'umgedreht') { U.gehoert = ''; return richtig('selbst'); } eintragen(null); U.vor = null; U.phase = 'frage'; $('#karte').className = 'karte'; $('#vorn').inert = false; $('#hinten').inert = true; griffe(); });
}
function urteil(gut, titel, text, neben, tun) {
  const u = $('#unten'); u.className = `unten ${gut ? 'gut' : 'schlecht'}`;
  u.innerHTML = `<div class="urteil" role="status">${gut ? SY.haken : SY.zu}<div><h2>${esc(titel)}</h2><p>${esc(text)}</p></div></div><button class="kn ${gut ? '' : 'rot'}" id="weiter">Weiter</button>${neben ? `<button class="leise" id="neben">${esc(neben)}</button>` : ''}`;
  $('#weiter').onclick = weiter; if (neben) $('#neben').onclick = tun; $('#weiter').focus({ preventScroll: true });
}
function weiter() {
  if (U.phase !== 'richtig' && U.phase !== 'falsch') return;
  still(); if (U.phase === 'richtig') U.ok++; else { U.hakte++; U.rest = L.zurueck(U.rest, U.jetzt); }
  U.vor = null; naechste();
}
function ende() {
  if (U.m !== 'ueben') return zusatzEnde();
  const t = heuteTag(), n = geschafft(); U = null;
  if (S.wahl.toene) klang(true);
  seite.innerHTML = `<div class="ende">${darumaBild({ links: true, rechts: true, froh: true })}<h1>Der Stapel ist leer!</h1><p class="sub">${mal(n, 'Wort', 'Wörter')} für heute geschafft, ${t.f ? `${t.f}-mal hat es gehakt` : 'ganz ohne Fehler'}. Beide Augen des Daruma sind ausgemalt.</p><div class="stapel"><button class="kn" id="zurueck">Weiter</button></div></div>`;
  $('#zurueck').onclick = () => gehe('start');
}
addEventListener('keydown', (e) => {
  if (!U || e.repeat || blatt.open || /INPUT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (U.phase === 'frage' && e.key.toLowerCase() === 'm') { e.preventDefault(); $('#mikro')?.click(); }
  else if (U.phase === 'frage' && U.m === 'hoeren' && /^[1-4]$/.test(e.key)) { e.preventDefault(); document.querySelectorAll('.option')[e.key - 1]?.click(); }
  else if (U.phase === 'frage' && e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('#drehen')?.click(); }
  else if (U.phase !== 'frage' && e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); weiter(); }
});

// ---------- Kanji ----------
const wink = (w) => (bildHtml(w) ? `<span class="bild">${bildHtml(w)}</span>` : `<span class="sub">${esc(w.de)}</span>`);
const kanjiVorn = (w, l) => `<div class="seite vorn kv" id="vorn"><button class="flaeche" id="um" aria-label="Karte umdrehen"></button>${U.neu ? '<span class="marke">Neu</span>' : ''}<span class="jp" lang="ja" style="${groesse(l)}">${esc(w.jp)}</span>${L.bildVerdeckt(w, S.kanji[w.id], woerter) ? `<button class="hoer" id="wink">${SY.galerie} ${bildHtml(w) ? 'Bild' : 'Hinweis'} zeigen</button>` : wink(w)}</div>`;
const kanjiTeile = (w) => `<div class="teile">${L.zeichenIn(w.jp).map((z, i, l) => `<button class="teil" data-zeichen="${z}"><b lang="ja">${z}</b>${KANJI?.[z] ? `<span>${esc(l.length > 2 ? KANJI[z][0].split(', ')[0] : KANJI[z][0])}</span>` : ''}</button>`).join('')}</div>`;
let extraKanji = false;
const kanjiStapel = () => L.kanjiStapel(woerter, S.stand, S.kanji, heute());
const kanjiKarten = () => { const k = kanjiStapel(); return extraKanji ? L.extraRunde(k.frei, S.kanji, heute()) : L.zusatzRunde(k); };
async function kanjiUeben() {
  const st = kanjiKarten(); extraKanji = false;
  await kanjiDaten().catch(console.error);
  if (ansicht === 'kanjirunde') runde(st, 'kanji');
}
/** Ende einer Runde im Kanji- oder Hörmodus. */
function zusatzEnde() {
  const { ok, hakte, m } = U, k = m === 'kanji' ? kanjiStapel() : hoerStapel(), n = Math.min(L.RUNDE, k.faellig.length + k.neu.length); U = null;
  if (S.wahl.toene) klang(true);
  seite.innerHTML = `<div class="ende">${darumaBild({ links: true, rechts: true, froh: true })}<h1>Runde geschafft!</h1><p class="sub">${mal(ok, 'Karte', 'Karten')} ${m === 'kanji' ? 'gelesen' : 'gehört'}, ${hakte ? `${hakte}-mal hat es gehakt` : 'ganz ohne Fehler'}.${n ? '' : ` Für heute hast du alle ${m === 'kanji' ? 'Kanji-Karten' : 'Hörkarten'} durch.`}</p><div class="stapel">${n ? `<button class="kn" id="noch">Noch eine Runde mit ${mal(n, 'Karte', 'Karten')}</button>` : ''}<button class="kn ${n ? 'hell' : ''}" id="zurueck">Fertig</button></div></div>`;
  $('#zurueck').onclick = () => gehe(m); if (n) $('#noch').onclick = () => gehe(m + 'runde');
}
const ZSTUFEN = [['neu', 'light-dark(#c3cbd0,#4d5f69)'], ['am Anfang', 'var(--ro)'], ['wird besser', '#ffb020'], ['sitzt', 'var(--gr)']];
/** Alle Zeichen aus den freigeschalteten Wörtern, jedes mit seinen Wörtern. */
function zeichenListe(frei) {
  const m = new Map();
  for (const w of frei) for (const z of L.zeichenIn(w.jp)) { if (!m.has(z)) m.set(z, []); m.get(z).push(w); }
  return m;
}
function kanjiSeite() {
  const { frei, faellig, neu } = kanjiStapel(), n = Math.min(L.RUNDE, faellig.length + neu.length), alle = [...zeichenListe(frei)].map(([z, w]) => [z, L.zeichenStufe(w, S.kanji)]);
  const extra = n ? 0 : L.extraRunde(frei, S.kanji, heute()).length, zahl = [0, 1, 2, 3].map((s) => alle.filter((x) => x[1] === s).length);
  const bald = woerter.filter((w) => { const e = S.stand[w.id]; return e && !e.p && e.r === 1 && L.zeichenIn(w.jp).length && !L.kanjiFrei(w, S.stand, S.kanji); }).length;
  const regel = 'Ein Wort mit Kanji kommt dazu, sobald du es beim normalen Üben an zwei Tagen richtig hattest oder „Kenne ich schon“ getippt hast.';
  kanjiDaten().catch(() => {});
  seite.innerHTML = `<header class="titel"><h1>Kanji</h1></header>` + (!frei.length
    ? `<div class="ende" style="padding-top:12px">${darumaBild({ links: false, rechts: false })}<h2>Noch keine Kanji freigeschaltet</h2><p class="sub">${regel}${bald ? ` ${mal(bald, 'Wort wartet', 'Wörter warten')} schon auf den zweiten Tag.` : ''}</p><div class="stapel"><button class="kn" id="normal">Wörter üben</button></div></div>`
    : `<section class="heute" style="padding-top:8px"><h2>${n ? `${mal(faellig.length + neu.length, 'Karte', 'Karten')} bereit` : 'Für heute alles gelesen'}</h2><p class="sub">${n ? [faellig.length && `${faellig.length} zum Wiederholen`, neu.length && `${neu.length} neu`].filter(Boolean).join(' und ') : 'Morgen geht es weiter, oder du übst freiwillig.'}</p>
      ${n ? `<button class="kn" id="kstart">Runde mit ${mal(n, 'Karte', 'Karten')} starten</button>` : extra ? `<button class="kn" id="kextra">Extra-Runde mit ${mal(extra, 'Karte', 'Karten')}</button>` : ''}</section>
    ${einrichtenNoetig() ? '<p class="klein sub" style="padding-bottom:18px">Zum Sprechen lädst du einmalig die Spracherkennung, das geht unter „Üben“.</p>' : ''}
    <section class="block"><h2>${mal(alle.length, 'Kanji', 'Kanji')} aus deinen Wörtern</h2><div class="anteile" aria-hidden="true">${ZSTUFEN.map(([, c], i) => (zahl[i] ? `<i style="flex:${zahl[i]};background:${c}"></i>` : '')).join('')}</div>
      <div class="zahlen">${ZSTUFEN.map(([t, c], i) => `<div style="--c:${c}"><b>${zahl[i]}</b><span>${t}</span></div>`).join('')}</div>
      <div class="zeichen">${alle.map(([z, s]) => `<button data-zeichen="${z}" style="--c:${ZSTUFEN[s][1]}" lang="ja" aria-label="${z}, ${ZSTUFEN[s][0]}">${z}</button>`).join('')}</div>
      <p class="klein sub">${regel}</p></section>`);
  const an = (id, f) => { const b = $('#' + id); if (b) b.onclick = f; };
  an('normal', () => gehe('start')); an('kstart', () => gehe('kanjirunde')); an('kextra', () => { extraKanji = true; gehe('kanjirunde'); });
}
/** Blatt zu einem Zeichen: Strichfolge, Bedeutung und die eigenen Wörter damit. */
async function zeichen(z) {
  const [bed, striche] = await zeichenDaten(z).catch(() => []), da = zeichenListe(kanjiStapel().frei).get(z) ?? [], s = L.zeichenStufe(da, S.kanji), spaeter = GRUND.filter((w) => w.jp.includes(z) && !da.includes(w)).length;
  const malen = () => `<svg viewBox="0 0 109 109" role="img" aria-label="Strichfolge von ${z}"><path class="kreuz" d="M54.5 4v101M4 54.5h101"/>${striche.map((d) => `<path class="grau" d="${d}"/>`).join('')}${striche.map((d, i) => `<path class="tusche" pathLength="1" d="${d}" style="animation-delay:${(0.25 + i * 0.55).toFixed(2)}s"/>`).join('')}</svg>`;
  zeigeBlatt(`<div class="gross">${striche ? `<div class="striche" id="striche">${malen()}</div>` : `<span class="jp" lang="ja">${z}</span>`}<h2>${esc(bed || z)}</h2><p class="sub">${striche ? `${mal(striche.length, 'Strich', 'Striche')} · ` : ''}${ZSTUFEN[s][0]}</p></div>
  ${striche ? `<button class="kn blau" id="malen">${SY.drehen} Strichfolge nochmal</button>` : ''}
  <h3>Deine Wörter damit</h3><div class="mitz">${da.map((w) => `<div class="zeile"><span class="b">${bildOderLeer(w)}</span><div class="t"><b lang="ja">${esc(w.jp)}</b><span><span lang="ja">${esc(w.k)}</span> · ${esc(w.de)}</span>${stufe(S.kanji[w.id]) || '<span>noch neu</span>'}</div><button class="rund" data-ton="${esc(w.id)}" aria-label="${esc(w.jp)} anhören">${SY.ton}</button></div>`).join('')}</div>
  ${spaeter ? `<p class="klein sub">Im Lernplan steckt es noch in ${mal(spaeter, 'weiteren Wort', 'weiteren Wörtern')}.</p>` : ''}<button class="leise" data-zu>Schließen</button>`, (b) => {
    if (striche) $('#malen', b).onclick = () => { $('#striche', b).innerHTML = malen(); };
    $('.mitz', b).onclick = (e) => { const t = e.target.closest('[data-ton]'); if (t) { tonFreigeben(); lies(woerter.find((x) => x.id === t.dataset.ton)); } };
  });
}

// ---------- Hören ----------
const bildVon = (x) => x.bild ?? x.p;
const hoerVorn = (w) => {
  const bekannt = woerter.filter((x) => S.stand[x.id] || S.hoeren[x.id]), l = L.auswahl(w, bekannt, GRUND, bildVon, klingtGleich);
  return `<div class="seite vorn hv" id="vorn">${U.neu ? '<span class="marke">Neu</span>' : ''}<button class="laut-gross" id="vor" aria-label="Wort anhören">${SY.ton}</button><div class="optionen">${l.map((x) => `<button class="option" data-o="${esc(x.id)}">${bildOderLeer(x)}<span${x.de.length > 28 ? ' class="lang"' : ''}>${esc(x.de)}</span></button>`).join('')}</div></div>`;
};
function hoerStart(w) {
  const sag = () => { tonFreigeben(); lies(w); $('#vor')?.classList.add('spielt'); setTimeout(() => $('#vor')?.classList.remove('spielt'), 900); };
  $('#vor').onclick = sag; setTimeout(() => U?.jetzt === w && U.phase === 'frage' && sag(), 280);
  $('.optionen').onclick = (e) => {
    const o = e.target.closest('[data-o]'); if (!o || U.phase !== 'frage') return; still();
    if (o.dataset.o === w.id) return richtig('gewaehlt');
    U.gehoert = woerter.find((x) => x.id === o.dataset.o)?.de ?? ''; falsch('gewaehlt');
  };
}
let extraHoeren = false;
const hoerStapel = () => L.hoerStapel(woerter.filter((w) => bildHtml(w)), S.stand, S.hoeren, heute());
const hoerKarten = () => { const k = hoerStapel(); return extraHoeren ? L.extraRunde(k.frei, S.hoeren, heute()) : L.zusatzRunde(k); };
function hoerUeben() { const st = hoerKarten(); extraHoeren = false; runde(st, 'hoeren'); }
function hoerSeite() {
  handyStimme();                                                                            // Android nennt seine Stimmen erst nach der ersten Frage
  const { frei, faellig, neu } = hoerStapel(), n = Math.min(L.RUNDE, faellig.length + neu.length), alle = frei.map((w) => { const e = S.hoeren[w.id]; return [w, !e ? 0 : e.s >= 4 ? 3 : e.s >= 2 ? 2 : 1]; });
  const extra = n ? 0 : L.extraRunde(frei, S.hoeren, heute()).length, zahl = [0, 1, 2, 3].map((s) => alle.filter((x) => x[1] === s).length);
  const bald = woerter.filter((w) => { const e = S.stand[w.id]; return e && !e.p && e.r === 1 && !L.frei(w, S.stand, S.hoeren); }).length;
  const regel = 'Du hörst ein Wort und tippst auf das passende Bild. Ein Wort kommt dazu, sobald du es beim normalen Üben an zwei Tagen richtig hattest oder „Kenne ich schon“ getippt hast.';
  seite.innerHTML = `<header class="titel"><h1>Hören</h1></header>` + (!frei.length
    ? `<div class="ende" style="padding-top:12px">${darumaBild({ links: false, rechts: false })}<h2>Noch keine Wörter freigeschaltet</h2><p class="sub">${regel}${bald ? ` ${mal(bald, 'Wort wartet', 'Wörter warten')} schon auf den zweiten Tag.` : ''}</p><div class="stapel"><button class="kn" id="normal">Wörter üben</button></div></div>`
    : `<section class="heute" style="padding-top:8px"><h2>${n ? `${mal(faellig.length + neu.length, 'Karte', 'Karten')} bereit` : 'Für heute alles gehört'}</h2><p class="sub">${n ? [faellig.length && `${faellig.length} zum Wiederholen`, neu.length && `${neu.length} neu`].filter(Boolean).join(' und ') : 'Morgen geht es weiter, oder du übst freiwillig.'}</p>
      ${n ? `<button class="kn" id="hstart">Runde mit ${mal(n, 'Karte', 'Karten')} starten</button>` : extra ? `<button class="kn" id="hextra">Extra-Runde mit ${mal(extra, 'Karte', 'Karten')}</button>` : ''}</section>
    <section class="block"><h2>${mal(alle.length, 'Wort', 'Wörter')} zum Hören</h2><div class="anteile" aria-hidden="true">${ZSTUFEN.map(([, c], i) => (zahl[i] ? `<i style="flex:${zahl[i]};background:${c}"></i>` : '')).join('')}</div>
      <div class="zahlen">${ZSTUFEN.map(([t, c], i) => `<div style="--c:${c}"><b>${zahl[i]}</b><span>${t}</span></div>`).join('')}</div>
      <div class="worte">${alle.slice(0, 300).map(([w, s]) => `<button data-wort="${esc(w.id)}" style="--c:${ZSTUFEN[s][1]}" lang="ja" aria-label="${esc(w.jp)}, ${ZSTUFEN[s][0]}">${esc(w.jp)}</button>`).join('')}</div>${alle.length > 300 ? `<p class="klein sub">und ${alle.length - 300} weitere</p>` : ''}
      <p class="klein sub">${regel}</p></section>`);
  const an = (id, f) => { const b = $('#' + id); if (b) b.onclick = f; };
  an('normal', () => gehe('start')); an('hstart', () => gehe('hoerenrunde')); an('hextra', () => { extraHoeren = true; gehe('hoerenrunde'); });
}

// ---------- Wörter ----------
let filter = 'plan', suche = '';
const stufeFarbe = (e) => (e.s >= 4 ? 'var(--gr)' : e.s >= 2 ? '#ffb020' : 'var(--ro)');
const stufe = (e) => (!e ? '' : e.p ? '<span>pausiert</span>' : `<div class="stufe" style="--c:${stufeFarbe(e)}" role="img" aria-label="Stufe ${e.s} von 6">${[1, 2, 3, 4, 5, 6].map((i) => `<i class="${i <= Math.max(1, e.s) ? 'an' : ''}"></i>`).join('')}</div>`);
const zeile = (w) => `<div class="zeile"><span class="b">${bildOderLeer(w)}</span><button class="t" data-wort="${esc(w.id)}"><b lang="ja">${esc(w.jp)}</b><span>${nackt(w.jp) !== w.k && !istKatakana(w.jp) ? `<span lang="ja">${esc(w.k)}</span> · ` : ''}${esc(w.de)}</span>${stufe(S.stand[w.id])}</button><button class="rund" data-ton="${esc(w.id)}" aria-label="${esc(w.jp)} anhören">${SY.ton}</button></div>`;
seite.addEventListener('click', (e) => {
  const t = e.target.closest('[data-ton]'), w = e.target.closest('[data-wort]');
  if (t) { tonFreigeben(); lies(woerter.find((x) => x.id === t.dataset.ton)); }
  if (w) einzeln(woerter.find((x) => x.id === w.dataset.wort));
  const z = e.target.closest('[data-zeichen]'); if (z) zeichen(z.dataset.zeichen);
});
function liste() {
  const chips = [['plan', 'Lernplan'], ['alle', 'Alle'], ['schwer', 'Schwierig'], ['sitzt', 'Sitzt'], ...(S.eigene.length ? [['eigene', 'Eigene']] : []), ...THEMEN];
  if (!chips.some((c) => c[0] === filter)) filter = 'plan';
  seite.innerHTML = `<header class="titel"><h1>Wörter</h1></header><input type="search" id="suche" placeholder="Deutsch oder Japanisch" aria-label="Wörter suchen" value="${esc(suche)}" autocomplete="off">
  <div class="chips" role="group" aria-label="Auswahl">${chips.map(([i, n, p]) => `<button class="chip" data-f="${i}" aria-pressed="${i === filter}">${p ? svg(BILDER[p]) : ''}${esc(n)}</button>`).join('')}</div><div id="treffer"></div>`;
  const zeigen = () => {
    const q = suche.trim().toLowerCase(), h = hira(q), thema = THEMEN.find((t) => t[0] === filter);
    const l = woerter.filter((w) => { const e = S.stand[w.id];
      if (q) return w.de.toLowerCase().includes(q) || w.jp.includes(q) || w.k.includes(h) || (q.length > 1 && romaji(w.k).startsWith(q));
      return filter === 'alle' || (filter === 'schwer' ? L.schwierig(e) : filter === 'sitzt' ? L.sitzt(e) : w.t === filter); });
    if (filter === 'schwer' && !q) l.sort((a, b) => L.schwaeche(S.stand[b.id]) - L.schwaeche(S.stand[a.id]));
    if (filter === 'plan' && !q) return planListe();
    const an = thema && !S.wahl.aus.includes(filter);
    $('#treffer').innerHTML = (thema && !q ? `<button class="schalter" role="switch" id="thema" aria-checked="${an}"><span>Neue Wörter aus diesem Thema lernen</span><i></i></button>` : '')
      + (l.slice(0, 120).map(zeile).join('') || `<p class="sub" style="padding:28px 0">${q ? 'Kein Wort gefunden. Unter „Neu“ kannst du es selbst anlegen.' : filter === 'schwer' ? 'Zurzeit macht dir kein Wort Probleme.' : 'Hier ist noch nichts. Übe ein paar Tage, dann füllt sich die Liste.'}</p>`)
      + (l.length > 120 ? `<p class="sub" style="padding:18px 0">${l.length - 120} weitere: Wähle ein Thema oder suche.</p>` : '');
    const t = $('#thema'); if (t) t.onclick = () => { S.wahl.aus = an ? [...S.wahl.aus, filter] : S.wahl.aus.filter((x) => x !== filter); speichern(); zeigen(); };
  };
  $('#suche').oninput = (e) => { suche = e.target.value; zeigen(); };
  $('.chips').onclick = (e) => { const c = e.target.closest('[data-f]'); if (!c) return; filter = c.dataset.f; suche = ''; $('#suche').value = ''; for (const x of document.querySelectorAll('.chip')) x.setAttribute('aria-pressed', x === c); zeigen(); };
  zeigen(); $(`.chip[data-f="${filter}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' });
}
function planListe() {
  const { l, jetzt } = L.etappen(GRUND, S.stand, S.wahl.aus);
  $('#treffer').innerHTML = `<p class="klein sub" style="padding:14px 0">Der Plan mischt Grundwörter und Neues, Wichtiges zuerst. Themen, die du ausschaltest, werden übersprungen. Eigene Wörter kommen vor dem Plan dran.</p>`
    + l.map((e) => `<details class="stufen" data-e="${e.nr - 1}"><summary><span><b>Etappe ${e.nr}</b><small>${e === jetzt ? 'Hier bist du gerade: ' : ''}${e.da ? `${e.da} von ${e.w.length} begonnen${e.sitzt ? `, ${e.sitzt} sitzen` : ''}` : mal(e.w.length, 'neues Wort', 'neue Wörter')}</small></span></summary><div></div></details>`).join('');
  for (const d of document.querySelectorAll('.stufen')) {
    const fuellen = () => { if (d.open && !d.lastElementChild.childElementCount) d.lastElementChild.innerHTML = l[d.dataset.e].w.map(zeile).join(''); };
    d.ontoggle = fuellen; if (l[d.dataset.e] === jetzt) { d.open = true; fuellen(); }
  }
}
const neuZeichnen = () => ({ start, woerter: liste, kanji: kanjiSeite, hoeren: hoerSeite }[ansicht]?.());
function einzeln(w) {
  const e = S.stand[w.id], tage = e && e.d - heute();
  zeigeBlatt(`<div class="gross">${bildHtml(w) ? `<span class="bild">${bildHtml(w)}</span>` : ''}<span class="jp" lang="ja">${esc(w.jp)}</span>${w.jp !== w.k ? `<span class="lesung" lang="ja">${esc(w.k)}</span>` : ''}<span class="romaji">${esc(w.r ?? romaji(w.k))}</span>${hoeflich(w)}<h2>${esc(w.de)}</h2>${w.h ? `<p class="sub">${esc(w.h)}</p>` : ''}
    <p class="sub">${!e ? 'Noch nicht geübt' : e.p ? 'Pausiert: kommt nicht mehr dran' : `${e.r}-mal richtig, ${e.f}-mal falsch. ${tage <= 0 ? 'Heute dran' : tage === 1 ? 'Morgen wieder dran' : `In ${tage} Tagen wieder dran`}`}</p>${S.kanji[w.id] ? `<p class="sub">Im Kanji-Modus ${S.kanji[w.id].r}-mal richtig, ${S.kanji[w.id].f}-mal falsch</p>` : ''}${S.hoeren[w.id] ? `<p class="sub">Im Hörmodus ${S.hoeren[w.id].r}-mal richtig, ${S.hoeren[w.id].f}-mal falsch</p>` : ''}</div>
  <div class="stapel"><button class="kn blau" id="ton">${SY.ton} Anhören</button><div class="zwei"><button class="kn hell" id="pause">${e?.p ? 'Wieder üben' : 'Pausieren'}</button>${w.eigen ? '<button class="kn hell" id="aendern">Ändern</button>' : e ? '<button class="kn hell" id="neu">Neu lernen</button>' : '<button class="kn hell" id="kann">Kenne ich</button>'}</div>${w.eigen ? '<button class="leise" id="loeschen">Wort löschen</button>' : ''}</div>`, (b) => {
    const an = (id, f) => { const k = $('#' + id, b); if (k) k.onclick = f; };
    an('ton', () => { tonFreigeben(); lies(w); });
    an('pause', () => { const x = S.stand[w.id] ??= { s: 0, d: heute(), r: 0, f: 0, z: 0 }; if (x.p) { delete x.p; if (!x.r && !x.f) delete S.stand[w.id]; } else x.p = 1; speichern(); b.close(); neuZeichnen(); });
    an('neu', () => { const alt = S.stand[w.id]; delete S.stand[w.id]; speichern(); b.close(); neuZeichnen(); melde(`„${w.de}“ beginnt von vorn.`, 'Rückgängig', () => { S.stand[w.id] = alt; speichern(); neuZeichnen(); }); });
    an('kann', () => { S.stand[w.id] = L.bekannt(heute()); speichern(); b.close(); neuZeichnen(); melde(`„${w.de}“ kommt erst in zwei bis drei Wochen zur Kontrolle.`, 'Rückgängig', () => { delete S.stand[w.id]; speichern(); neuZeichnen(); }); });
    an('aendern', () => bearbeiten(w));
    an('loeschen', () => { const i = S.eigene.indexOf(w), alt = S.stand[w.id], altK = S.kanji[w.id], altH = S.hoeren[w.id]; S.eigene.splice(i, 1); delete S.stand[w.id]; delete S.kanji[w.id]; delete S.hoeren[w.id]; sammeln(); speichern(); b.close(); neuZeichnen(); melde(`„${w.de}“ gelöscht.`, 'Rückgängig', () => { S.eigene.splice(i, 0, w); if (alt) S.stand[w.id] = alt; if (altK) S.kanji[w.id] = altK; if (altH) S.hoeren[w.id] = altH; sammeln(); speichern(); neuZeichnen(); }); });
  });
}

// ---------- Hinzufügen ----------
const eigenId = (jp, k) => `eigen:${jp}/${k}`;
const gibtEs = (jp, k) => woerter.find((w) => nackt(w.jp) === nackt(jp) && w.k === k);
let FUND = null;                                                                 // die Trefferliste, die gerade zu sehen ist
function hinzu() {
  FUND = null;
  seite.innerHTML = `<header class="titel"><h1>Vokabeln hinzufügen</h1><p class="sub">Eigene Wörter kommen als Nächstes dran, noch vor dem Lernplan.</p></header>
  <section class="stapel" style="padding-bottom:26px"><h2>Aus einem Foto</h2><p class="klein sub">Nimm eine Vokabelliste, eine Buchseite oder einen Screenshot. Die App liest Wörter und Sätze, übersetzt sie und zeigt dir, was schon dabei ist. Das Bild bleibt auf dem Handy.</p>
  <div class="zwei"><button class="kn" id="kam">${SY.kamera} Foto</button><button class="kn hell" id="gal">${SY.galerie} Galerie</button></div><input type="file" id="f1" accept="image/*" capture="environment" hidden><input type="file" id="f2" accept="image/*" hidden></section>
  <section class="block"><h2>Von Hand</h2><div id="hand"></div></section>`;
  for (const [k, f] of [['kam', 'f1'], ['gal', 'f2']]) { $('#' + k).onclick = () => $('#' + f).click(); $('#' + f).onchange = (e) => e.target.files[0] && ausschnitt(e.target.files[0]); }
  formular($('#hand'), {}, (w) => { neuesWort(w); melde(`„${w.de}“ ist im Stapel.`); hinzu(); }, 'Wort hinzufügen');
}
function neuesWort({ de, jp, k, p, bild }) {
  const id = eigenId(jp, k); if (S.eigene.some((w) => w.id === id)) return;
  S.eigene.push({ id, t: 'eigene', eigen: 1, de, jp, k, ...(p ? { p } : {}), ...(bild ? { bild } : {}) }); sammeln(); speichern();
}
// ---------- Wörter aus Daruma Lesen ----------
let POST = [], postGefragt = '';
/** Holt, was in Daruma Lesen übertragen wurde, und fragt einmal nach. Mitten im Üben stört es nicht. */
async function postHolen() {
  try {
    await Post.kenntSchreiben(woerter); const l = await Post.lesen(), doppelt = l.filter((w) => gibtEs(w.jp, hira(w.k)));
    if (doppelt.length) await Post.leeren(doppelt.map((w) => w.id));
    POST = l.filter((w) => !doppelt.includes(w));
  } catch (e) { console.error(e); POST = []; }
  if (ansicht !== 'start') return; if (POST.length || $('#post')) start();
  const schl = POST.map((w) => w.id).join(); if (POST.length && schl !== postGefragt && !blatt.open) { postGefragt = schl; postZeigen(); }
}
function postZeigen() {
  const l = POST, n = l.length; if (!n) return;
  zeigeBlatt(`<h2>${n === 1 ? 'Dieses Wort' : `${n} Wörter`} aus Daruma Lesen übernehmen?</h2><div class="post">${l.map((w) => `<p><b lang="ja">${w.jp === w.k ? esc(w.jp) : `<ruby>${esc(w.jp)}<rt>${esc(w.k)}</rt></ruby>`}</b><span>${esc(w.de)}</span></p>`).join('')}</div>
    <div class="stapel"><button class="kn" id="ja">${n === 1 ? 'Übernehmen' : `Alle ${n} übernehmen`}</button><button class="kn hell" data-zu>Später</button><button class="leise" id="weg">Nicht übernehmen</button></div>`, (b) => {
    $('#ja', b).onclick = async () => {
      $('#ja', b).disabled = true; let alle = {}, bz = null, bu = null;
      try { [alle, { bildZu: bz }, bu] = await Promise.all([alleBilder(), import('./lesen.js'), buch()]); } catch (e) { console.error(e); }   // ohne Bilder geht es auch
      for (const w of l) { const k = hira(w.k).replace(/[\s。、！？!?]/g, ''); if (gibtEs(w.jp, k)) continue; neuesWort({ de: w.de, jp: w.jp, k, p: bu?.de.get(w.de.toLowerCase())?.[0]?.p ?? bz?.(w.de, alle) ?? undefined }); }
      await speichern(); await Post.leeren(l.map((w) => w.id)).catch(console.error); POST = []; b.close(); zeigen(); Post.kenntSchreiben(woerter).catch(() => {});
      melde(`${mal(n, 'Wort ist', 'Wörter sind')} im Stapel.`);
    };
    $('#weg', b).onclick = async () => { await Post.leeren(l.map((w) => w.id)).catch(console.error); POST = []; b.close(); start(); melde('In Ordnung. In Daruma Lesen bleiben die Wörter gemerkt.'); };
  });
}
function formular(ort, w, fertig, knopf) {
  let wahl = { p: w.p, bild: w.bild }, selbst = !!(w.p || w.bild);
  ort.innerHTML = `<form class="stapel" novalidate><label class="feld">Deutsch<input type="text" id="wde" value="${esc(w.de)}" maxlength="120" autocomplete="off"></label><div class="chips" id="vor" style="margin-block:0" hidden></div>
  <label class="feld">Japanisch<input type="text" id="wjp" lang="ja" value="${esc(w.jp)}" maxlength="48" autocomplete="off" autocapitalize="none"></label><button type="button" class="kn hell" id="wueb" hidden></button><label class="feld">Lesung in Hiragana<input type="text" id="wk" lang="ja" value="${esc(w.k)}" maxlength="100" autocomplete="off" autocapitalize="none"></label>
  <button type="button" class="wahlbild" id="wb"></button><p id="wfehler" style="color:var(--rot)" role="alert" hidden></p><button class="kn">${esc(knopf)}</button></form>`;
  const f = (i) => $('#' + i, ort), zeig = () => { f('wb').innerHTML = `<span class="b">${bildOderLeer(wahl)}</span><span>${wahl.p || wahl.bild ? 'Bild ändern' : 'Bild auswählen'}</span>`; };
  const bildVon = async (de) => { if (selbst || !de) return; const { bildZu } = await import('./lesen.js'); wahl = { p: (await buch()).de.get(de.toLowerCase())?.[0]?.p ?? bildZu(de, await alleBilder().catch(() => ({}))) ?? undefined }; zeig(); };
  zeig(); if (w.p && !BILDER[w.p]) alleBilder().then(zeig);
  f('wde').onchange = async () => { const de = f('wde').value.trim(); if (!de) return; const b = await buch(); const k = (b.de.get(de.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')) ?? []).filter((x, i, l) => l.findIndex((y) => y.jp === x.jp && y.k === x.k) === i).slice(0, 6);
    f('vor').hidden = !k.length || !!f('wjp').value; f('vor').replaceChildren(...k.map((x) => { const c = Object.assign(document.createElement('button'), { type: 'button', className: 'chip', textContent: x.jp === x.k ? x.jp : `${x.jp} ${x.k}`, lang: 'ja' }); c.onclick = () => { f('wjp').value = x.jp; f('wk').value = x.k; f('vor').hidden = true; }; return c; })); bildVon(de); };
  f('wjp').onchange = async () => { const jp = f('wjp').value.trim(); if (!jp || f('wk').value) return; const e = (await buch()).finde(jp); if (e) { f('wk').value = istKana(jp) ? hira(jp) : e.k; if (!f('wde').value) { f('wde').value = e.de; bildVon(e.de); } } else if (istKana(jp)) f('wk').value = hira(jp);
    const k = f('wueb'); k.hidden = !hatJapanisch(jp) || !!(f('wde').value.trim() && f('wk').value); if (k.hidden) return;
    k.disabled = false; k.textContent = `Übersetzen lassen (lädt einmal ${MB} MB)`; if (await geladen()) helfen(); };
  // Steht es nicht im Wörterbuch, übersetzt die App selbst und füllt die leeren Felder.
  const helfen = async () => {
    const jp = f('wjp').value.trim(), k = f('wueb'); k.disabled = true; k.textContent = 'Wird übersetzt …'; $('#meldung').replaceChildren();
    try {
      await uebersetze([jp], async (_, x) => {
        if (f('wjp').value.trim() !== jp) return; if (!f('wde').value.trim()) f('wde').value = x.de; if (!f('wk').value.trim()) f('wk').value = x.k;
        const [{ satzBild }, { woerterIm }] = await Promise.all([import('./lesen.js'), import('./satz.js')]), p = satzBild(woerterIm(jp, await buch())); if (p && !selbst) { wahl = { p }; if (!BILDER[p]) await alleBilder().catch(() => {}); zeig(); } else bildVon(x.de);
      }, (p) => { if (p < 1) k.textContent = `Übersetzer wird geladen, ${Math.round(p * 100)} %`; });
      k.hidden = true;
    } catch (e) { console.error(e); k.disabled = false; k.textContent = 'Nochmal versuchen'; melde('Das Übersetzen hat nicht geklappt. Beim ersten Mal brauchst du dafür Internet.', null, null, 8000); }
  };
  f('wueb').onclick = helfen;
  f('wb').onclick = () => bildWaehlen(f('wde').value, (x) => { selbst = true; wahl = x; zeig(); });
  $('form', ort).onsubmit = (e) => {
    e.preventDefault(); const de = f('wde').value.trim(), jp = f('wjp').value.trim().replace(/(?<=.)[。！!…]+$/, ''); let k = hira(f('wk').value).replace(/[\s。、！？!?]/g, ''); if (!k && istKana(jp)) k = hira(jp);
    const da = gibtEs(jp, k), fehler = !de ? 'Das deutsche Wort fehlt.' : !hatJapanisch(jp) ? 'Das japanische Wort fehlt, geschrieben in Kana oder Kanji.' : !k || !istKana(k) ? 'Die Lesung in Hiragana fehlt. Die App braucht sie, um deine Aussprache zu prüfen.' : da && da !== w ? `„${jp}“ gibt es schon („${da.de}“).` : '';
    f('wfehler').hidden = !fehler; f('wfehler').textContent = fehler; if (!fehler) fertig({ de, jp, k, ...wahl });
  };
}
function bearbeiten(w) {
  zeigeBlatt('<h2>Wort ändern</h2><div id="aend"></div><button class="leise" data-zu>Abbrechen</button>', (b) => formular($('#aend', b), w, (x) => {
    const alt = w.id, st = S.stand[alt], ka = w.jp === x.jp && S.kanji[alt], ho = w.k === x.k && S.hoeren[alt]; delete S.stand[alt]; delete S.kanji[alt]; delete S.hoeren[alt]; delete w.p; delete w.bild; for (const c of ['_f', '_l', '_k']) delete w[c];
    Object.assign(w, { de: x.de, jp: x.jp, k: x.k, id: eigenId(x.jp, x.k) }, x.p && { p: x.p }, x.bild && { bild: x.bild }); if (st) S.stand[w.id] = st; if (ka) S.kanji[w.id] = ka; if (ho) S.hoeren[w.id] = ho; speichern(); b.close(); neuZeichnen();
  }, 'Speichern'));
}
async function bildWaehlen(q, fertig) {
  const alt = blatt.open ? [...blatt.childNodes] : null, klick = blatt.onclick;
  const alle = await alleBilder(), { bilderSuche } = await import('./lesen.js');
  const zurueck = () => { if (alt) { blatt.replaceChildren(...alt); blatt.onclick = klick; } else blatt.close(); };
  blatt.replaceChildren();
  zeigeBlatt(`<h2>Bild auswählen</h2><input type="search" id="bq" aria-label="Bilder suchen" placeholder="Zum Beispiel Tasse" value="${esc(q)}"><div class="gitter" id="bg"></div><div class="zwei"><button class="kn hell" id="bf">${SY.galerie} Eigenes</button><button class="kn hell" id="bo">Ohne Bild</button></div><button class="leise" id="bz">Zurück</button><input type="file" id="bd" accept="image/*" hidden>`, (b) => {
    const zeig = () => { let n = bilderSuche($('#bq', b).value, alle); const nix = !n.length; if (nix) n = bilderSuche('', alle); $('#bg', b).innerHTML = (nix ? '<p class="sub klein" style="grid-column:1/-1">Dazu gibt es kein Bild. Such nach einem ähnlichen Wort oder nimm ein eigenes.</p>' : '') + n.map((x) => `<button type="button" data-p="${esc(x)}" aria-label="${esc(alle[x][0].split(' ').slice(0, 3).join(' '))}">${svg(alle[x][1])}</button>`).join(''); };
    zeig(); $('#bq', b).oninput = zeig; $('#bg', b).onclick = (e) => { const k = e.target.closest('[data-p]'); if (k) { zurueck(); fertig({ p: k.dataset.p }); } };
    $('#bo', b).onclick = () => { zurueck(); fertig({}); }; $('#bz', b).onclick = zurueck; $('#bf', b).onclick = () => $('#bd', b).click();
    $('#bd', b).onchange = async (e) => { try { const i = await createImageBitmap(e.target.files[0]), s = Math.min(i.width, i.height), c = document.createElement('canvas'); c.width = c.height = 360; c.getContext('2d').drawImage(i, (i.width - s) / 2, (i.height - s) / 2, s, s, 0, 0, 360, 360); zurueck(); fertig({ bild: c.toDataURL('image/jpeg', 0.8) }); } catch { melde('Dieses Bild lässt sich nicht öffnen.'); } };
  });
}
async function ausschnitt(datei) {
  let bild; try { bild = await createImageBitmap(datei); } catch { return melde('Dieses Bild lässt sich nicht öffnen.'); }
  const a = { x: 0.03, y: 0.03, b: 0.94, h: 0.94 };
  seite.innerHTML = `<header class="titel"><h1>Ausschnitt wählen</h1><p class="sub">Zieh die Ecken so, dass nur der Text im Rahmen ist, den du lernen möchtest.</p></header><div class="schnitt"><canvas></canvas><div class="rahmen">${['0 0', '1 0', '0 1', '1 1'].map((e) => `<i data-e="${e}" style="left:${e[0] * 100}%;top:${e[2] * 100}%"></i>`).join('')}</div></div><div class="stapel" style="padding:18px 0"><button class="kn" id="lesen">Vokabeln erkennen</button><button class="leise" id="ab">Abbrechen</button></div><div id="stand"></div>`;
  const c = $('.schnitt canvas'), r = $('.rahmen'), f = Math.min(1, 1200 / bild.width); c.width = bild.width * f; c.height = bild.height * f; c.getContext('2d').drawImage(bild, 0, 0, c.width, c.height);
  const zeig = () => Object.assign(r.style, { left: a.x * 100 + '%', top: a.y * 100 + '%', width: a.b * 100 + '%', height: a.h * 100 + '%' }); zeig();
  r.onpointerdown = (e) => {
    r.setPointerCapture(e.pointerId); const b = c.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, v = { ...a }, ecke = e.target.dataset.e?.split(' ').map(Number);
    const g = (x, u, o) => Math.max(u, Math.min(o, x));
    r.onpointermove = (m) => { const dx = (m.clientX - x0) / b.width, dy = (m.clientY - y0) / b.height;
      if (!ecke) { a.x = g(v.x + dx, 0, 1 - v.b); a.y = g(v.y + dy, 0, 1 - v.h); }
      else { if (ecke[0]) a.b = g(v.b + dx, 0.1, 1 - v.x); else { a.x = g(v.x + dx, 0, v.x + v.b - 0.1); a.b = v.x + v.b - a.x; } if (ecke[1]) a.h = g(v.h + dy, 0.04, 1 - v.y); else { a.y = g(v.y + dy, 0, v.y + v.h - 0.04); a.h = v.y + v.h - a.y; } } zeig(); };
    r.onpointerup = r.onpointercancel = () => { r.onpointermove = null; };
  };
  $('#ab').onclick = hinzu;
  $('#lesen').onclick = async () => {
    const k = $('#lesen'); k.disabled = true; k.textContent = 'Wird gelesen …'; const st = $('#stand'); st.innerHTML = '<div class="balken"><i style="width:4%"></i></div><p class="sub klein" style="margin-top:8px">Beim ersten Mal lädt die App dafür rund 10 MB.</p>';
    try {
      const m = await import('./lesen.js'), [b, alle] = await Promise.all([buch(), alleBilder()]);
      const { text: t, unsicher } = await m.textAus(m.vorbereiten(bild, a), (p) => { const i = $('#stand i'); if (i) i.style.width = 4 + p * 96 + '%'; });
      if (ansicht !== 'neu' || !k.isConnected) return;
      gefunden(m.vorschlaege(t, b, unsicher).map((v) => schonDa({ ...v, p: v.p ?? m.bildZu(v.de, alle) ?? undefined })), t);
    } catch (e) { console.error(e); st.innerHTML = ''; k.disabled = false; k.textContent = 'Vokabeln erkennen'; melde('Das Bild ließ sich nicht lesen. Beim ersten Mal brauchst du dafür Internet.', null, null, 8000); }
  };
}
/** Gibt es das Wort schon? Einen Satz erkennt die App auch ohne Lesung wieder. */
function schonDa(v) {
  const da = v.k ? gibtEs(v.jp, v.k) : v.satz && woerter.find((w) => nackt(w.jp) === nackt(v.jp));
  return Object.assign(v, da ? { de: da.de, k: da.k, p: da.p, bild: da.bild, da: true } : { da: false });
}
function gefunden(l, gelesen = '') {
  FUND = l; let phase = '';                                                       // '', 'frage', 'laedt' oder 'fehler'
  const fertig = (v) => v.an && !v.da && v.k && v.de, offen = () => l.filter((v) => !v.da && (!v.k || !v.de)), hier = () => FUND === l && ansicht === 'neu';
  const kasten = () => {
    const n = offen().length; if (!n || !phase) return '';
    if (phase === 'laedt') return '<section class="ueber"><h2 id="uet">Wird übersetzt …</h2><div class="balken"><i id="uei" style="width:3%"></i></div></section>';
    return `<section class="ueber"><h2>${phase === 'fehler' ? 'Das hat nicht geklappt' : 'Soll die App übersetzen?'}</h2><p class="klein sub">${phase === 'fehler' ? 'Prüfe die Verbindung und versuch es noch einmal.' : `Dafür lädt sie einmal rund ${MB} MB, am besten im WLAN. Danach übersetzt sie direkt auf dem Handy, auch ohne Internet.`}</p><button class="kn" id="ueb">${phase === 'fehler' ? 'Nochmal versuchen' : 'Übersetzer laden'}</button></section>`;
  };
  const uebersetzen = async () => {
    const o = offen(); phase = 'laedt'; zeig();
    try {
      await uebersetze(o.map((v) => v.satz ?? v.jp), (i, x) => {
        const v = o[i]; if (!v.de && x.de) { v.de = x.de; v.auto = true; } if (!v.k && istKana(x.k)) v.k = x.k;
        schonDa(v); if (hier()) zeig();
      }, (p) => { if (hier() && p < 1 && $('#uei')) { $('#uei').style.width = 3 + p * 97 + '%'; $('#uet').textContent = p < 0.99 ? `Übersetzer wird geladen, ${Math.round(p * 100)}\u00a0%` : 'Gleich fertig …'; } });
      phase = ''; navigator.storage?.persist?.().catch(() => {});
    } catch (e) { console.error(e); phase = 'fehler'; }
    if (hier()) zeig();
  };
  const zeile = (v, i) => {
    const hinweis = v.da ? 'schon dabei' : !v.de ? (phase === 'laedt' ? 'wird übersetzt …' : 'Übersetzung fehlt') : !v.k ? 'Lesung fehlt' : v.auto ? 'automatisch übersetzt' : '', les = v.k && v.k !== nackt(v.jp) ? esc(v.k) : '';
    return `<div class="fund ${!v.da && (!v.sicher || (!v.satz && (!v.k || !v.de))) ? 'pruefe' : ''}"><input type="checkbox" data-i="${i}" aria-label="${esc(v.jp)} übernehmen" ${fertig(v) ? 'checked' : ''} ${v.da || !v.k || !v.de ? 'disabled' : ''}><span class="b">${bildOderLeer(v)}</span><div><b lang="ja">${esc(v.jp)}</b>${v.satz ? `${les ? `<span lang="ja">${les}</span>` : ''}${v.de ? `<span>${esc(v.de)}</span>` : ''}` : `<span>${les ? `<span lang="ja" style="display:inline">${les}</span> · ` : ''}${esc(v.de || 'ohne Übersetzung')}</span>`}${hinweis ? `<em>${hinweis}</em>` : ''}</div>${v.da ? '<span></span>' : `<button class="rund" data-a="${i}" aria-label="${esc(v.jp)} ändern">${SY.stift}</button>`}</div>`;
  };
  const zeig = () => {
    const y = scrollY, roh = gelesen.replace(/\s+/g, ' ').trim().slice(0, 120);
    seite.innerHTML = `<header class="titel"><h1>${l.length ? 'Bitte kurz prüfen' : 'Keine Vokabeln gefunden'}</h1><p class="sub">${l.length ? `Tippe auf den Stift, um etwas zu ändern.${l.some((v) => !v.da && !v.sicher) ? ' Gelb hinterlegte Wörter hat die App vielleicht falsch gelesen.' : ''}` : 'Probier es mit einem schärferen Foto oder einem kleineren Ausschnitt.'}</p>${!l.length && hatJapanisch(roh) ? `<p class="sub">Gelesen hat die App: <span lang="ja">${esc(roh)}</span></p>` : ''}</header>
    ${kasten()}${l.map(zeile).join('')}
    <div class="stapel" style="padding:20px 0">${l.length ? '<button class="kn" id="dazu"></button>' : ''}<button class="kn hell" id="anders">Anderes Bild</button></div>`;
    scrollTo(0, y);
    const k = $('#dazu'), z = () => { if (k) { const n = l.filter(fertig).length; k.disabled = !n; k.textContent = n ? `${mal(n, 'Karte', 'Karten')} hinzufügen` : l.every((v) => v.da) ? 'Alles schon dabei' : 'Nichts ausgewählt'; } }; z();
    for (const c of document.querySelectorAll('[data-i]')) c.onchange = () => { l[c.dataset.i].an = c.checked; z(); };
    for (const c of document.querySelectorAll('[data-a]')) c.onclick = () => { const v = l[c.dataset.a]; zeigeBlatt('<h2>Karte ändern</h2><div id="aend"></div><button class="leise" data-zu>Abbrechen</button>', (b) => formular($('#aend', b), v, (x) => { delete v.p; delete v.bild; delete v.auto; Object.assign(v, x, { sicher: true, an: true, da: false }); b.close(); zeig(); }, 'Übernehmen')); };
    $('#anders').onclick = hinzu; if ($('#ueb')) $('#ueb').onclick = uebersetzen;
    if (k) k.onclick = () => { const x = l.filter(fertig); x.forEach(neuesWort); melde(`${mal(x.length, 'Karte', 'Karten')} hinzugefügt. Sie ${x.length === 1 ? 'kommt' : 'kommen'} als Nächstes dran.`); gehe('start'); };
  };
  zeig(); scrollTo(0, 0);
  if (offen().length) geladen().then((da) => { if (!hier()) return; if (da) uebersetzen(); else { phase = 'frage'; zeig(); } });
}

// ---------- Einstellungen ----------
function einstellungen() {
  const w = S.wahl, sch = (k, t, s = '') => `<button class="schalter" role="switch" data-s="${k}" aria-checked="${w[k]}"><span>${t}${s ? `<small>${s}</small>` : ''}</span><i></i></button>`;
  const hs = handyStimme();
  seite.innerHTML = `<header class="titel"><h1>Einstellungen</h1></header>
  <div class="schalter" style="cursor:default"><span>Neue Wörter pro Tag</span><span class="zaehler"><button id="wen" aria-label="Weniger">−</button><b id="nz" aria-live="polite">${w.neu}</b><button id="mehr" aria-label="Mehr">+</button></span></div>
  ${sch('ruby', 'Hiragana über Katakana')}${sch('umschrift', 'Lateinische Umschrift zeigen')}${sch('vorlesen', 'Auch richtige Wörter vorlesen')}${sch('autoMikro', 'Mikrofon von selbst starten', 'Bei jeder neuen Karte, zum freihändigen Üben')}${sch('toene', 'Töne bei richtig und falsch')}
  <section class="block" style="margin-top:10px"><h2>Japanische Stimme</h2><select id="stimme" aria-label="Japanische Stimme"><option value="auto">Automatisch</option>${hs ? '<option value="handy">Stimme des Handys</option>' : ''}<option value="mio">Eingebaut: Mio</option><option value="yamato">Eingebaut: Yamato</option></select>
  <p class="klein sub">${hs ? 'Automatisch nutzt die Stimme deines Handys. Klingt sie nicht gut, probier eine eingebaute (einmalig 10 MB).' : 'Dein Handy bietet diesem Browser keine japanische Stimme ohne Internet an. Deshalb spricht die eingebaute (einmalig 10 MB).'}</p>${sch('langsam', 'Langsam vorlesen')}<button class="kn hell" id="probe">${SY.ton} Probe hören</button></section>
  <section class="block"><h2>Sicherung</h2><p class="klein sub">Dein Lernstand liegt nur in diesem Browser. Wenn du die Browserdaten löschst oder das Handy wechselst, brauchst du eine Sicherungsdatei.</p><div class="zwei"><button class="kn hell" id="sich">Sichern</button><button class="kn hell" id="wieder">Einspielen</button></div><input type="file" id="sf" accept="application/json,.json" hidden></section>
  <section class="block"><h2>Datenschutz</h2><p class="klein">Stimme, Fotos, eigene Wörter und Lernstand verlassen dein Handy nicht. Die App lädt nur ihre eigenen Dateien; Verbindungen zu anderen Servern sind gesperrt. Es gibt kein Konto, keine Cookies und keine Statistik.</p>
  <details><summary>Quellen und Lizenzen</summary><ul><li>Bilder: Fluent Emoji von Microsoft (MIT), Suchwörter von emojibase und Unicode CLDR</li><li>Flaggen: circle-flags von HatScripts (MIT)</li><li>Reihenfolge im Lernplan: nach Häufigkeiten aus wordfreq von Robyn Speer (CC BY-SA 4.0) und der JLPT-N5-Liste von tanos.co.uk (CC BY)</li><li>Strichfolge der Kanji: <a href="https://kanjivg.tagaini.net/">KanjiVG</a> von Ulrich Apel (CC BY-SA 3.0), gekürzt</li><li>Wörterbuch: JMdict der <a href="https://www.edrdg.org/">Electronic Dictionary Research and Development Group</a> (CC BY-SA 4.0), aufbereitet von jmdict-simplified</li><li>Spracherkennung und Stimme: chibi-runtime, chibi-asr, chibi-tts, chibi-yomi von Simulacra (Apache 2.0)</li><li>Texterkennung: Tesseract und tesseract.js (Apache 2.0)</li><li>Übersetzer: Modelle von <a href="https://github.com/mozilla/translations">Firefox Translations</a> und <a href="https://github.com/browsermt/bergamot-translator">bergamot-translator</a> (MPL 2.0)</li><li>Schriften: Nunito und M PLUS Rounded 1c (SIL OFL 1.1)</li></ul></details></section>
  <button class="leise" id="weg" style="color:var(--rot)">Lernstand löschen</button>`;
  $('#stimme').value = !hs && w.stimme === 'handy' ? 'auto' : w.stimme;
  for (const b of document.querySelectorAll('[data-s]')) b.onclick = () => { const k = b.dataset.s; w[k] = !w[k]; b.setAttribute('aria-checked', w[k]); speichern(); };
  const neu = (d) => () => { w.neu = Math.max(0, Math.min(30, w.neu + d)); $('#nz').textContent = w.neu; speichern(); }; $('#wen').onclick = neu(-1); $('#mehr').onclick = neu(1);
  $('#stimme').onchange = (e) => { w.stimme = e.target.value; speichern(); };
  $('#probe').onclick = () => { tonFreigeben(); lies(GRUND.find((x) => x.jp === '新幹線')); };
  $('#sich').onclick = () => {
    const a = document.createElement('a'), d = new Date(), n = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })); a.download = `daruma-sicherung-${n}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); melde('Die Sicherung liegt in deinen Downloads.');
  };
  $('#wieder').onclick = () => $('#sf').click();
  $('#sf').onchange = async (e) => { const d = e.target.files[0]; e.target.value = ''; if (!d) return; try { const x = pruefen(JSON.parse(await d.text())); if (await frage('Sicherung einspielen?', `Sie enthält ${mal(Object.keys(x.stand).length, 'geübtes Wort', 'geübte Wörter')} und ${mal(x.eigene.length, 'eigenes Wort', 'eigene Wörter')}. Dein jetziger Lernstand wird ersetzt.`, 'Einspielen')) { await ersetzen(x); sammeln(); einstellungen(); melde('Sicherung eingespielt.'); } } catch (f) { melde(f instanceof SyntaxError ? 'Das ist keine Sicherung dieser App.' : f.message); } };
  $('#weg').onclick = async () => { if (await frage('Lernstand wirklich löschen?', 'Fortschritt, Tage in Folge und eigene Wörter gehen verloren. Die Einstellungen bleiben.', 'Alles löschen', 'rot')) { await ersetzen({ ...leer(), wahl: S.wahl }); sammeln(); gehe('start'); melde('Du fängst wieder bei null an.'); } };
}

// ---------- Rahmen ----------
const ANSICHTEN = { start, ueben, kanji: kanjiSeite, kanjirunde: kanjiUeben, hoeren: hoerSeite, hoerenrunde: hoerUeben, woerter: liste, neu: hinzu, optionen: einstellungen };
const MENUE = [['start', 'Üben', SY.karten], ['kanji', 'Kanji', SY.kanji], ['hoeren', 'Hören', SY.hoeren], ['woerter', 'Wörter', SY.liste], ['neu', 'Neu', SY.plus], ['optionen', 'Optionen', SY.regler]];
const gehe = (a) => { if (location.hash === '#' + a) zeigen(); else location.hash = a; };
function zeigen() {
  const a = ANSICHTEN[location.hash.slice(1)] ? location.hash.slice(1) : 'start';
  abbrechen(); still(); if (blatt.open) blatt.close();
  if (a !== 'ueben' && !a.endsWith('runde')) { document.body.classList.remove('uebt'); U = null; }
  ansicht = a; leiste.hidden = false;
  leiste.innerHTML = MENUE.map(([i, n, s]) => `<a href="#${i}" ${i === a ? 'aria-current="page"' : ''}>${s}${n}</a>`).join('');
  if (a === 'ueben' && !heutigerStapel().length) return gehe('start');
  if (a === 'kanjirunde' && !kanjiKarten().length) return gehe('kanji');
  if (a === 'hoerenrunde' && !hoerKarten().length) return gehe('hoeren');
  ANSICHTEN[a](); scrollTo(0, 0);
}
let tagJetzt = heute();
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { abbrechen(); still(); return; }
  const neuerTag = tagJetzt !== heute(); tagJetzt = heute();
  if ((await auffrischen().catch(() => false)) || neuerTag) { sammeln(); if (['start', 'woerter', 'kanji', 'hoeren'].includes(ansicht) || (U && neuerTag)) zeigen(); }
  postHolen();
});
addEventListener('hashchange', zeigen);
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installieren = e; if (ansicht === 'start') start(); });
addEventListener('appinstalled', () => { installieren = null; if (ansicht === 'start') start(); melde('Installiert. Du findest den Daruma auf deinem Startbildschirm.'); });

async function bereitschaft() {
  if (!('serviceWorker' in navigator)) return;
  const hatte = !!navigator.serviceWorker.controller; let laedt = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hatte && !laedt) { laedt = true; location.reload(); } });
  const r = await navigator.serviceWorker.register('sw.js');
  const anbieten = (w) => melde('Es gibt eine neue Version.', 'Aktualisieren', () => w.postMessage('jetzt'), 0);
  if (r.waiting && hatte) anbieten(r.waiting);
  r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) anbieten(w); }); });
}
try {
  const [d, b] = await Promise.all([holen('data/woerter.json'), holen('data/bilder.json'), modelleDa(), laden().catch((e) => { console.error(e); melde('Dein Lernstand ist in diesem Fenster nicht erreichbar, zum Beispiel im privaten Modus.', null, null, 0); })]);
  GRUND = d.woerter; THEMEN = d.themen; BILDER = b; sammeln();
  if (S.eigene.some((w) => w.p && !BILDER[w.p])) await alleBilder().catch(() => {});
  zeigen(); postHolen(); bereitschaft().catch(console.error);
} catch (e) { console.error(e); seite.innerHTML = '<p class="warte">Die App konnte nicht geladen werden. Prüfe die Verbindung und lade die Seite neu.</p>'; }
