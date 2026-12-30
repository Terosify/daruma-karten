// Gezeichnetes: Daruma, Landschaft und die Symbole der Bedienung.

const strich = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" class="sy"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}</g>${extra}</svg>`;
export const SY = {
  kanji: strich('<path d="M12 2.6v2.6M4.4 9V6.4h15.2V9M8 10.6h7.6L12 13.4v5.9q0 2-2.6 1.6M4.6 15.4h14.8"/>'),
  hoeren: strich('<path d="M4 14.500v-2.500a8 8 0 0 1 16 0v2.500"/><rect x="2.800" y="13.500" width="4.600" height="7" rx="2" fill="currentColor"/><rect x="16.600" y="13.500" width="4.600" height="7" rx="2" fill="currentColor"/>'),
  mikro: strich('<rect x="9" y="2.5" width="6" height="11.5" rx="3" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7"/>'),
  drehen: strich('<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.6M20 3.6v5h-5M20 12a8 8 0 0 1-13.7 5.6L4 15.4M4 20.4v-5h5"/>'),
  tasten: strich('<rect x="2.5" y="5.5" width="19" height="13" rx="3"/><path d="M6.5 9.5h.01M10.2 9.5h.01M13.8 9.5h.01M17.5 9.5h.01M6.5 14.5h.01M17.5 14.5h.01M10 14.5h4"/>'),
  ton: strich('<path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.5z" fill="currentColor"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18.300 6.200a8.200 8.200 0 0 1 0 11.600"/>'),
  zu: strich('<path d="M5.500 5.500l13 13M18.500 5.500l-13 13"/>'),
  haken: strich('<path d="M4.500 12.800l5 5 10-11.300"/>'),
  karten: strich('<rect x="3" y="6.500" width="12" height="15" rx="2.500"/><path d="M8.500 3.200l9.800 1.700a2.500 2.500 0 0 1 2 2.900l-1.700 9.700"/>'),
  liste: strich('<path d="M9 6h11.500M9 12h11.500M9 18h11.500M4 6h.01M4 12h.01M4 18h.01"/>'),
  plus: strich('<path d="M12 4.500v15M4.500 12h15"/>'),
  regler: strich('<path d="M4 7h8M18 7h2M4 17h2M12 17h8"/><circle cx="15" cy="7" r="2.800"/><circle cx="9" cy="17" r="2.800"/>'),
  kamera: strich('<path d="M4.500 7.500h3l1.600-2.700h5.800l1.600 2.700h3a2 2 0 0 1 2 2v8.500a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V9.500a2 2 0 0 1 2-2z"/><circle cx="12" cy="13.300" r="3.700"/>'),
  galerie: strich('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M4 17l5-5.500 4 4 3-2.800 4.500 4.300"/><circle cx="15.500" cy="8.800" r="1.300"/>'),
  stift: strich('<path d="M4 20l1-4.500L16.500 4a2.100 2.100 0 0 1 3 0l.5.500a2.100 2.100 0 0 1 0 3L8.500 19z"/>'),
  suche: strich('<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500l5 5"/>'),
};

/** Der Daruma. Ein Auge malt man beim Vorsatz aus, das zweite, wenn er geschafft ist. */
export function daruma({ links = false, rechts = false, froh = false } = {}) {
  const auge = (x, da) => `<ellipse cx="${x}" cy="92" rx="21" ry="22" fill="#fff" stroke="#2a2326" stroke-width="4"/>` + (da ? `<circle cx="${x}" cy="93" r="11" fill="#1c1719"/><circle cx="${x + 4}" cy="88" r="3.600" fill="#fff"/>` : '');
  return `<g>
  <path d="M100 6C156 6 190 46 192 104c1 34-8 62-24 80-10 11-34 16-68 16s-58-5-68-16C16 166 7 138 8 104 10 46 44 6 100 6z" fill="#d92b3a"/>
  <path d="M168 184c16-18 25-46 24-80-1-37-15-67-40-83 14 22 21 48 20 78-2 48-30 82-78 90-20 3-40 2-58-6 11 12 34 17 64 17 34 0 58-5 68-16z" fill="#b01d30"/>
  <path d="M52 24c-16 12-27 29-31 50" fill="none" stroke="#f0757c" stroke-width="9" stroke-linecap="round"/>
  <path d="M100 46c40-14 68 8 68 46 0 36-26 58-68 58s-68-22-68-58c0-38 28-60 68-46z" fill="#fbe3cf"/>
  <path d="M40 70c10-16 30-20 48-9-12-2-20 1-26 6-8-3-15-2-22 3zM160 70c-10-16-30-20-48-9 12-2 20 1 26 6 8-3 15-2 22 3z" fill="#1c1719"/>
  ${auge(70, links)}${auge(130, rechts)}
  <path d="M94 104q6 7 12 0" fill="none" stroke="#c98c6d" stroke-width="4" stroke-linecap="round"/>
  ${froh ? '<path d="M82 122q18 20 36 0z" fill="#8c1524" stroke="#1c1719" stroke-width="3.500" stroke-linejoin="round"/>' : '<path d="M86 126q14 8 28 0" fill="none" stroke="#1c1719" stroke-width="4.500" stroke-linecap="round"/>'}
  <path d="M44 124c4 10 12 15 22 16M156 124c-4 10-12 15-22 16" fill="none" stroke="#1c1719" stroke-width="6" stroke-linecap="round"/>
  <circle cx="44" cy="112" r="8" fill="#f3a08c" opacity=".7"/><circle cx="156" cy="112" r="8" fill="#f3a08c" opacity=".7"/>
  <g fill="none" stroke="#f6c445" stroke-width="6" stroke-linecap="round"><path d="M22 132c4 24 16 40 34 48M178 132c-4 24-16 40-34 48M80 170c-2 8-7 14-14 18M120 170c2 8 7 14 14 18M100 164v24"/><path d="M86 176h28"/></g></g>`;
}
export const darumaBild = (o) => `<svg viewBox="0 0 200 206" class="daruma" aria-hidden="true">${daruma(o)}</svg>`;

/** Landschaft für die Startseite; Farben kommen aus dem Stil, damit es nachts Nacht ist. */
export const landschaft = (o) => `<svg viewBox="0 0 800 440" preserveAspectRatio="xMidYMax slice" class="szene" aria-hidden="true">
<defs><linearGradient id="hi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="h1"/><stop offset="1" class="h2"/></linearGradient>
<linearGradient id="fu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="f1"/><stop offset="1" class="f2"/></linearGradient>
<clipPath id="fc"><path d="M150 352C235 300 285 150 330 118q14-8 28 0 12 6 24 0 14-8 28 0c45 32 95 182 180 234z"/></clipPath></defs>
<rect width="800" height="440" fill="url(#hi)"/>
<circle cx="560" cy="118" r="54" class="sonne"/>
<g class="wolke"><path d="M96 138a22 22 0 0 1 22-22 32 32 0 0 1 60-8 26 26 0 0 1 42 20 18 18 0 0 1-4 36H112a14 14 0 0 1-16-26zM610 210a16 16 0 0 1 18-16 24 24 0 0 1 45-5 20 20 0 0 1 31 16 13 13 0 0 1-3 26H624a11 11 0 0 1-14-21z"/></g>
<g clip-path="url(#fc)"><rect x="140" y="100" width="460" height="260" fill="url(#fu)"/><path d="M370 100c60 40 130 180 240 260H440c-20-70-30-170-70-260z" class="fs"/>
<path d="M280 100h180v84l-22-16-18 30-24-24-22 34-24-32-20 20-18-26-32 22z" class="schnee"/></g>
<path d="M0 330c70-40 150-44 230-14s170 34 260 4 210-36 310 6v120H0z" class="w1"/>
<path d="M0 372c110-34 210-20 320-2s250 10 480-22v92H0z" class="w2"/>
<ellipse cx="400" cy="416" rx="104" ry="15" class="schatten"/>
<svg x="292" y="196" width="216" height="223" viewBox="0 0 200 206">${daruma(o)}</svg>
<g><path d="M-10 20C90 6 190 14 296 62M196 26c14-16 30-22 48-22" fill="none" class="ast" stroke-width="9" stroke-linecap="round"/>
<g class="bluete">${[[60, 20], [120, 14], [172, 26], [206, 14], [236, 40], [294, 64], [266, 50], [244, 8]].map(([x, y], i) => `<g transform="translate(${x} ${y}) scale(${1 + (i % 3) * 0.22}) rotate(${i * 27})">${[0, 72, 144, 216, 288].map((w) => `<ellipse cx="0" cy="-8" rx="6" ry="8" transform="rotate(${w})"/>`).join('')}<circle r="3.500" class="mitte"/></g>`).join('')}</g></g>
</svg>`;
