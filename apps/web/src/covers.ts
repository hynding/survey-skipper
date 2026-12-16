import type { Cover } from 'survey-skipper';

/**
 * The web app's built-in cover illustrations, and the suggestions that match them to a survey's topic. Each one is a
 * small hand-drawn SVG scene at 320 × 160, served as a `data:` URL so that several covers on one page never share
 * gradient ids.
 */
export interface Illustration {
  /** The name a definition's `cover.illustration` uses. */
  name: string;
  /** A short label for pickers, such as "Coffee break". */
  label: string;
  /** Describes the picture for screen readers when the survey's cover has no `alt` of its own. */
  alt: string;
  /** Words in a survey's title, description or questions that make this illustration a good fit. */
  keywords: string[];
  svg: string;
}

const W = 320;
const H = 160;

/** A cheerful face: eyes with a glint, a smile and rosy cheeks, centred on (x, y). */
function face(x: number, y: number, s = 1, ink = '#3a2418'): string {
  return `<g transform="translate(${String(x)} ${String(y)}) scale(${String(s)})">
<ellipse cx="-7" cy="0" rx="2.6" ry="3.4" fill="${ink}"/><ellipse cx="7" cy="0" rx="2.6" ry="3.4" fill="${ink}"/>
<circle cx="-6.1" cy="-1.3" r="0.95" fill="#fff"/><circle cx="7.9" cy="-1.3" r="0.95" fill="#fff"/>
<path d="M-4.5 5 Q0 9.5 4.5 5" stroke="${ink}" stroke-width="2" fill="none" stroke-linecap="round"/>
<ellipse cx="-12.5" cy="5" rx="3.6" ry="2.1" fill="#ff6f8a" opacity=".5"/><ellipse cx="12.5" cy="5" rx="3.6" ry="2.1" fill="#ff6f8a" opacity=".5"/>
</g>`;
}

/** A five-pointed star centred on (x, y) with outer radius r. */
function starPath(x: number, y: number, r: number): string {
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? r : r * 0.48;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push(`${(x + radius * Math.cos(angle)).toFixed(1)} ${(y + radius * Math.sin(angle)).toFixed(1)}`);
  }
  return `M${points.join('L')}Z`;
}

/** A four-pointed sparkle. */
function sparkle(x: number, y: number, r: number, fill = '#fff'): string {
  const k = r * 0.22;
  return `<path d="M${String(x)} ${String(y - r)}Q${String(x + k)} ${String(y - k)} ${String(x + r)} ${String(y)}Q${String(x + k)} ${String(y + k)} ${String(x)} ${String(y + r)}Q${String(x - k)} ${String(y + k)} ${String(x - r)} ${String(y)}Q${String(x - k)} ${String(y - k)} ${String(x)} ${String(y - r)}Z" fill="${fill}"/>`;
}

function cloud(x: number, y: number, s = 1, opacity = 0.95): string {
  return `<g transform="translate(${String(x)} ${String(y)}) scale(${String(s)})" fill="#fff" opacity="${String(opacity)}">
<ellipse cx="0" cy="0" rx="22" ry="11"/><circle cx="-8" cy="-6" r="10"/><circle cx="7" cy="-9" r="12"/><circle cx="17" cy="-2" r="8"/></g>`;
}

function sky(top: string, bottom: string): string {
  return `<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect width="${String(W)}" height="${String(H)}" fill="url(#bg)"/>`;
}

function shadow(x: number, y: number, rx: number, ry = rx / 6): string {
  return `<ellipse cx="${String(x)}" cy="${String(y)}" rx="${String(rx)}" ry="${String(ry)}" fill="#1b1340" opacity=".16"/>`;
}

function boat(x: number, y: number, s: number, sail: string, withFace = false): string {
  return `<g transform="translate(${String(x)} ${String(y)}) scale(${String(s)})">
<ellipse cx="0" cy="14" rx="30" ry="4" fill="#0b4a70" opacity=".3"/>
<path d="M-30 -2 Q0 4 30 -2 L21 12 Q0 16 -21 12 Z" fill="#96552a"/>
<path d="M-30 -2 Q0 4 30 -2 L27 3 Q0 9 -27 3 Z" fill="#e7b877"/>
<path d="M-2 0 V-38" stroke="#5a3418" stroke-width="2.5" stroke-linecap="round"/>
<path d="M0 -36 L24 -4 L0 -4 Z" fill="${sail}"/><path d="M-4 -32 L-22 -4 L-4 -4 Z" fill="#fff"/>
<path d="M-2 -38 l-12 -4 l12 -4 z" fill="#ff5d3b"/>
${withFace ? face(4, 6, 0.55) : ''}
</g>`;
}

const sea = `${sky('#9fe2f0', '#e9fbf7')}
<defs><linearGradient id="water" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#43c6d3"/><stop offset=".55" stop-color="#1f93b4"/><stop offset="1" stop-color="#125c86"/></linearGradient>
<radialGradient id="sun"><stop offset=".6" stop-color="#ffd36b"/><stop offset="1" stop-color="#ffd36b" stop-opacity="0"/></radialGradient></defs>
<circle cx="262" cy="40" r="34" fill="url(#sun)"/><circle cx="262" cy="40" r="19" fill="#ffc94a"/>
${cloud(70, 36, 1.1)}${cloud(190, 26, 0.75, 0.85)}
<path d="M0 96 Q40 88 80 96 T160 96 T240 96 T320 96 V160 H0 Z" fill="url(#water)"/>
${boat(86, 104, 1.05, '#2fbf9f', true)}${boat(186, 122, 0.8, '#ffc94a')}${boat(262, 98, 0.6, '#ff8a5b')}
<path d="M14 138 q10 -6 20 0 t20 0 M130 146 q10 -6 20 0 t20 0 M236 136 q10 -6 20 0 t20 0" stroke="#fff" stroke-opacity=".55" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;

const coffee = `${sky('#ffe7c9', '#ffc7a0')}
<defs><linearGradient id="mug" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9a6b"/><stop offset="1" stop-color="#e0503a"/></linearGradient></defs>
<rect y="128" width="320" height="32" fill="#b97a4a"/><rect y="128" width="320" height="5" fill="#d79a66"/>
${shadow(160, 136, 52, 7)}
<path d="M196 78 h10 a20 20 0 0 1 0 40 h-10" stroke="#c9472f" stroke-width="10" fill="none"/>
<path d="M116 60 h88 v54 a22 22 0 0 1 -22 22 h-44 a22 22 0 0 1 -22 -22 z" fill="url(#mug)"/>
<path d="M124 66 v44 a14 14 0 0 0 8 12" stroke="#fff" stroke-opacity=".35" stroke-width="5" fill="none" stroke-linecap="round"/>
<ellipse cx="160" cy="60" rx="44" ry="9" fill="#ffd1b3"/><ellipse cx="160" cy="61" rx="38" ry="6" fill="#6b3b22"/>
<path d="M150 61 q6 -3 12 0 q-6 3 -12 0" fill="#c98a5a"/>
${face(160, 96, 1.3)}
<g stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".85">
<path d="M144 46 q-8 -10 0 -20 t0 -20"/><path d="M162 42 q-8 -10 0 -20 t0 -18"/><path d="M180 46 q-8 -10 0 -20 t0 -16"/></g>
${shadow(262, 136, 30, 5)}
<circle cx="262" cy="118" r="26" fill="#e9a45c"/><circle cx="262" cy="116" r="23" fill="#ff8fb3"/><circle cx="262" cy="116" r="8" fill="#b97a4a"/>
<g stroke-width="3" stroke-linecap="round"><path d="M248 104 l4 2" stroke="#fff"/><path d="M272 102 l-3 4" stroke="#ffd36b"/><path d="M278 120 l-4 -1" stroke="#6cc3e8"/><path d="M250 126 l3 -3" stroke="#7ad66b"/><path d="M266 132 l3 -2" stroke="#fff"/></g>
<g fill="#6b3b22"><ellipse cx="54" cy="126" rx="9" ry="6" transform="rotate(-20 54 126)"/><ellipse cx="76" cy="130" rx="9" ry="6" transform="rotate(15 76 130)"/></g>
<g stroke="#3f2010" stroke-width="1.6" fill="none"><path d="M47 127 q7 -2 14 -2"/><path d="M69 128 q7 3 14 3"/></g>
${sparkle(40, 40, 8)}${sparkle(286, 46, 6)}`;

const rocket = `${sky('#1d1f52', '#5a2f86')}
<defs><linearGradient id="body" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c9d1ea"/></linearGradient>
<linearGradient id="flame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3a0"/><stop offset=".5" stop-color="#ffb43a"/><stop offset="1" stop-color="#ff5d3b" stop-opacity="0"/></linearGradient>
<linearGradient id="planet" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb37a"/><stop offset="1" stop-color="#e0507a"/></linearGradient></defs>
<g fill="#fff">${[[24, 22, 1.4], [60, 70, 1], [100, 30, 1.6], [140, 120, 1], [200, 20, 1.2], [230, 92, 1.5], [290, 30, 1.1], [300, 120, 1.4], [20, 130, 1], [260, 140, 1]].map(([x, y, r]) => `<circle cx="${String(x)}" cy="${String(y)}" r="${String(r)}" opacity=".85"/>`).join('')}</g>
${sparkle(176, 30, 7)}${sparkle(40, 96, 5)}
<circle cx="62" cy="118" r="30" fill="url(#planet)"/><path d="M40 104 q14 6 40 -4 M38 124 q22 6 46 -2" stroke="#fff" stroke-opacity=".25" stroke-width="4" fill="none"/>
<ellipse cx="62" cy="118" rx="50" ry="10" fill="none" stroke="#ffd36b" stroke-width="4" transform="rotate(-14 62 118)"/>
<g transform="translate(206 84) rotate(32)">
<path d="M-12 40 Q0 92 12 40 Z" fill="url(#flame)"/><path d="M-6 40 Q0 70 6 40 Z" fill="#fff8d0"/>
<path d="M-18 22 L-34 44 L-16 40 Z" fill="#ff5d3b"/><path d="M18 22 L34 44 L16 40 Z" fill="#e0402a"/>
<path d="M0 -56 C22 -34 22 10 16 42 H-16 C-22 10 -22 -34 0 -56 Z" fill="url(#body)"/>
<path d="M0 -56 C10 -46 15 -36 17 -28 H-17 C-15 -36 -10 -46 0 -56 Z" fill="#ff5d3b"/>
<rect x="-6" y="34" width="12" height="10" rx="2" fill="#8b93b8"/>
<circle cx="0" cy="-6" r="13" fill="#6cc3e8" stroke="#8b93b8" stroke-width="4"/>
<path d="M-6 -12 a8 8 0 0 1 8 -5" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round"/>
${face(0, -4, 0.6, '#1d1f52')}
</g>
${cloud(140, 152, 1.2, 0.5)}${cloud(254, 156, 1.4, 0.45)}`;

const lighthouse = `${sky('#2b2d6e', '#ffb27a')}
<defs><linearGradient id="beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff3b0" stop-opacity=".75"/><stop offset="1" stop-color="#fff3b0" stop-opacity="0"/></linearGradient>
<linearGradient id="beam-left" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#fff3b0" stop-opacity=".75"/><stop offset="1" stop-color="#fff3b0" stop-opacity="0"/></linearGradient>
<linearGradient id="dusk-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4f9a"/><stop offset="1" stop-color="#1d2558"/></linearGradient></defs>
<circle cx="52" cy="34" r="14" fill="#fff6d8"/><circle cx="58" cy="30" r="12" fill="#5b4a8e"/>
<g fill="#fff" opacity=".8"><circle cx="110" cy="20" r="1.3"/><circle cx="150" cy="40" r="1"/><circle cx="292" cy="18" r="1.4"/><circle cx="20" cy="70" r="1"/></g>
${sparkle(250, 30, 6)}
<path d="M200 44 L320 20 L320 76 Z" fill="url(#beam)"/><path d="M188 44 L60 16 L60 70 Z" fill="url(#beam-left)"/>
<path d="M0 112 Q40 106 80 112 T160 112 T240 112 T320 112 V160 H0 Z" fill="url(#dusk-sea)"/>
<path d="M148 122 Q170 96 196 102 Q226 98 252 124 Z" fill="#2a2440"/>
<path d="M181 56 L207 56 L214 112 L174 112 Z" fill="#fff"/>
<path d="M179 70 L209 70 L211 84 L177 84 Z M176 96 L212 96 L213 108 L175 108 Z" fill="#ff5d3b"/>
<rect x="179" y="36" width="30" height="20" rx="3" fill="#ffe27a"/><rect x="179" y="36" width="30" height="20" rx="3" fill="none" stroke="#2a2440" stroke-width="3"/>
<path d="M174 36 L194 22 L214 36 Z" fill="#ff5d3b"/><circle cx="194" cy="20" r="3" fill="#2a2440"/>
<rect x="172" y="55" width="44" height="4" rx="2" fill="#2a2440"/>
<rect x="189" y="90" width="10" height="16" rx="5" fill="#2a2440"/>
${face(194, 46, 0.6, '#2a2440')}
${boat(84, 122, 0.55, '#ffc94a')}
<path d="M20 140 q10 -5 20 0 t20 0 M240 146 q10 -5 20 0 t20 0" stroke="#fff" stroke-opacity=".35" stroke-width="2" fill="none" stroke-linecap="round"/>`;

const stars = `${sky('#fff2c9', '#ffd5e6')}
<g fill="none" stroke-width="10" opacity=".55"><path d="M40 160 A120 120 0 0 1 280 160" stroke="#ff8a8a"/><path d="M52 160 A108 108 0 0 1 268 160" stroke="#ffc94a"/><path d="M64 160 A96 96 0 0 1 256 160" stroke="#7ad66b"/><path d="M76 160 A84 84 0 0 1 244 160" stroke="#6cc3e8"/></g>
<defs><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe066"/><stop offset="1" stop-color="#ffab2e"/></linearGradient></defs>
${[[52, 112, 18], [100, 92, 22], [212, 92, 22], [260, 112, 18]].map(([x, y, r]) => `${shadow(x ?? 0, (y ?? 0) + (r ?? 0) + 6, (r ?? 0) * 0.8, 3)}<path d="${starPath(x ?? 0, y ?? 0, r ?? 0)}" fill="url(#gold)" stroke="#ffab2e" stroke-width="4" stroke-linejoin="round"/>`).join('')}
${shadow(156, 130, 30, 5)}
<path d="${starPath(156, 80, 40)}" fill="url(#gold)" stroke="#f5961e" stroke-width="6" stroke-linejoin="round"/>
${face(156, 84, 1.1)}
<g fill="#3a2418">${face(100, 94, 0.55)}${face(212, 94, 0.55)}</g>
${sparkle(30, 40, 9)}${sparkle(290, 46, 8)}${sparkle(156, 18, 7, '#ffab2e')}${sparkle(70, 30, 5, '#ff8a8a')}${sparkle(250, 28, 5, '#6cc3e8')}`;

const confettiBits = [[30, 30, '#ff5d3b', 20], [64, 108, '#2fbf9f', -30], [120, 24, '#ffc94a', 45], [292, 120, '#8a6cff', 10], [270, 34, '#2fbf9f', -15], [180, 140, '#ff5d3b', 60], [20, 130, '#8a6cff', -40], [240, 150, '#ffc94a', 25], [150, 64, '#ff8fb3', -20], [306, 70, '#ff5d3b', 35]] as const;
const party = `${sky('#ffe0f0', '#e2dcff')}
<path d="M0 10 Q80 34 160 14 T320 12" stroke="#7a5ca8" stroke-width="2" fill="none"/>
${[[20, 16, '#ff5d3b'], [54, 23, '#ffc94a'], [88, 27, '#2fbf9f'], [122, 24, '#8a6cff'], [196, 15, '#ff8fb3'], [230, 11, '#ffc94a'], [264, 10, '#2fbf9f'], [298, 11, '#ff5d3b']].map(([x, y, c]) => `<path d="M${String(x)} ${String(y)} l14 0 l-7 16 z" fill="${String(c)}"/>`).join('')}
${confettiBits.map(([x, y, c, r]) => `<rect x="${String(x - 4)}" y="${String(y - 2)}" width="8" height="4" rx="1" fill="${c}" transform="rotate(${String(r)} ${String(x)} ${String(y)})"/>`).join('')}
${[[96, 74, '#2fbf9f', '#1f9e83', -8], [222, 70, '#8a6cff', '#6a4ee0', 8], [160, 62, '#ff5d3b', '#d9442a', 0]].map(([x, y, c, d, r]) => `<g transform="rotate(${String(r)} ${String(x)} 160)">
<path d="M${String(x)} ${String(Number(y) + 34)} q-8 20 4 36 t-4 40" stroke="#7a5ca8" stroke-width="1.6" fill="none"/>
<ellipse cx="${String(x)}" cy="${String(y)}" rx="28" ry="34" fill="${String(c)}"/>
<path d="M${String(Number(x) + 22)} ${String(Number(y) - 10)} a28 34 0 0 1 -18 40" stroke="${String(d)}" stroke-width="6" fill="none" opacity=".6"/>
<ellipse cx="${String(Number(x) - 10)}" cy="${String(Number(y) - 14)}" rx="6" ry="9" fill="#fff" opacity=".45" transform="rotate(25 ${String(Number(x) - 10)} ${String(Number(y) - 14)})"/>
<path d="M${String(Number(x) - 4)} ${String(Number(y) + 37)} h8 l-4 -5 z" fill="${String(d)}"/></g>`).join('')}
${face(160, 66, 1)}
${sparkle(40, 70, 8)}${sparkle(282, 88, 7)}`;

const pizza = `${sky('#fff1c4', '#ffd49a')}
<g>${Array.from({ length: 16 }, (_, i) => `<rect x="${String(i * 20)}" y="${String(i % 2 === 0 ? 128 : 144)}" width="20" height="16" fill="#e8483a"/><rect x="${String(i * 20)}" y="${String(i % 2 === 0 ? 144 : 128)}" width="20" height="16" fill="#fff"/>`).join('')}</g>
${shadow(160, 134, 70, 8)}
<g transform="rotate(-8 160 90)">
<path d="M98 36 Q160 18 222 36 L164 138 Q160 144 156 138 Z" fill="#ffc94a"/>
<path d="M98 36 Q160 18 222 36 L218 46 Q160 28 102 46 Z" fill="#d98a3a"/>
<path d="M94 34 Q160 12 226 34 Q228 44 220 44 Q160 24 100 44 Q92 44 94 34 Z" fill="#e9a45c"/>
<path d="M120 64 q4 10 -2 18 M200 64 q-6 10 0 18 M150 118 q6 6 0 12" stroke="#ffe08a" stroke-width="6" fill="none" stroke-linecap="round"/>
<circle cx="126" cy="56" r="9" fill="#d9442a"/><circle cx="196" cy="58" r="9" fill="#d9442a"/><circle cx="168" cy="114" r="7" fill="#d9442a"/><circle cx="142" cy="100" r="6" fill="#d9442a"/>
<path d="M180 92 q8 -10 16 -2 q-8 8 -16 2 z" fill="#3fae5a"/><path d="M118 80 q6 -10 14 -4 q-6 8 -14 4 z" fill="#3fae5a"/>
${face(161, 74, 1.15)}
</g>
${sparkle(48, 40, 8)}${sparkle(276, 50, 7)}${sparkle(262, 20, 4, '#ff8a5b')}`;

const balloon = `${sky('#9fdcf5', '#effaff')}
<defs><clipPath id="env"><path d="M160 104 C120 86 112 56 118 40 C126 14 194 14 202 40 C208 56 200 86 160 104 Z"/></clipPath></defs>
${cloud(56, 44, 1)}${cloud(262, 70, 0.9)}${cloud(220, 24, 0.6, 0.8)}
<g transform="translate(66 92) scale(.35)"><path d="M0 40 C-30 26 -36 4 -32 -8 C-26 -28 26 -28 32 -8 C36 4 30 26 0 40 Z" fill="#ffc94a"/><rect x="-7" y="48" width="14" height="10" rx="2" fill="#96552a"/></g>
<path d="M0 132 Q70 104 150 128 T320 118 V160 H0 Z" fill="#7ccf72"/><path d="M0 146 Q90 124 190 146 T320 140 V160 H0 Z" fill="#4fae5c"/>
<g fill="#3a7a3a"><circle cx="268" cy="118" r="8"/><circle cx="282" cy="120" r="6"/><rect x="266" y="120" width="3" height="10"/></g>
<g clip-path="url(#env)"><rect x="100" y="0" width="120" height="110" fill="#ff5d3b"/>
<rect x="132" y="0" width="16" height="110" fill="#fff"/><rect x="172" y="0" width="16" height="110" fill="#fff"/>
<rect x="100" y="0" width="16" height="110" fill="#ffc94a"/><rect x="204" y="0" width="16" height="110" fill="#ffc94a"/>
<path d="M188 20 C206 40 200 80 170 100 L230 110 L230 0 Z" fill="#000" opacity=".12"/></g>
<path d="M150 101 L152 118 M170 101 L168 118" stroke="#5a3418" stroke-width="1.6"/>
<rect x="148" y="116" width="24" height="16" rx="3" fill="#b9743c"/><rect x="148" y="116" width="24" height="4" rx="2" fill="#e7b877"/>
${face(160, 58, 1.05)}
<path d="M90 30 q5 -5 10 0 q5 -5 10 0 M240 46 q4 -4 8 0 q4 -4 8 0" stroke="#3a4a6a" stroke-width="2" fill="none" stroke-linecap="round"/>`;

const books = `${sky('#dff4e6', '#c9e7ff')}
<rect y="130" width="320" height="30" fill="#c08a5a"/><rect y="130" width="320" height="5" fill="#dcae80"/>
${shadow(150, 136, 66, 6)}
<rect x="94" y="110" width="118" height="22" rx="4" fill="#2f6fb4"/><rect x="100" y="114" width="106" height="4" rx="2" fill="#fff" opacity=".7"/><rect x="94" y="110" width="12" height="22" rx="3" fill="#1f4f8a"/>
<rect x="102" y="88" width="100" height="22" rx="4" fill="#ff8a5b"/><rect x="110" y="92" width="86" height="4" rx="2" fill="#fff" opacity=".7"/><rect x="190" y="88" width="12" height="22" rx="3" fill="#e0603a"/>
<rect x="110" y="68" width="88" height="20" rx="4" fill="#2fbf9f"/><rect x="116" y="72" width="76" height="4" rx="2" fill="#fff" opacity=".7"/><rect x="110" y="68" width="10" height="20" rx="3" fill="#1f9e83"/>
<circle cx="154" cy="48" r="20" fill="#ff5d5d"/><circle cx="146" cy="42" r="6" fill="#fff" opacity=".35"/>
<path d="M154 30 q2 -8 6 -10" stroke="#6b3b22" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M158 26 q12 -8 16 2 q-10 4 -16 -2 z" fill="#3fae5a"/>
${face(154, 50, 0.85)}
<g transform="rotate(28 244 96)"><rect x="236" y="44" width="16" height="84" rx="2" fill="#ffc94a"/><rect x="236" y="44" width="16" height="10" fill="#ff8fb3"/><rect x="236" y="54" width="16" height="4" fill="#c9d1ea"/><path d="M236 128 L244 144 L252 128 Z" fill="#f2d0a4"/><path d="M241 138 L244 144 L247 138 Z" fill="#3a2418"/></g>
<g font-family="Georgia, serif" font-weight="700" font-size="22"><text x="34" y="60" fill="#2f6fb4" transform="rotate(-12 40 54)">A</text><text x="62" y="96" fill="#ff8a5b" transform="rotate(10 68 90)">b</text><text x="266" y="50" fill="#2fbf9f" transform="rotate(8 272 44)">c</text></g>
${sparkle(46, 122, 6)}${sparkle(290, 96, 7)}`;

const plant = `${sky('#e6f8d9', '#fff5cc')}
<g stroke="#ffc94a" stroke-width="4" stroke-linecap="round">${Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return `<path d="M${(266 + 28 * Math.cos(a)).toFixed(1)} ${(40 + 28 * Math.sin(a)).toFixed(1)} L${(266 + 38 * Math.cos(a)).toFixed(1)} ${(40 + 38 * Math.sin(a)).toFixed(1)}"/>`; }).join('')}</g>
<circle cx="266" cy="40" r="20" fill="#ffc94a"/>${face(266, 40, 0.6, '#b86a00')}
${shadow(160, 142, 44, 6)}
<path d="M160 76 C150 50 120 36 96 42 C104 66 130 80 160 80 Z" fill="#4fae5c"/><path d="M160 78 C120 60 106 46 98 44" stroke="#2f7a3a" stroke-width="2" fill="none"/>
<path d="M160 76 C170 46 200 30 226 36 C218 62 190 78 160 80 Z" fill="#7ccf72"/><path d="M160 78 C196 58 212 42 224 38" stroke="#3a8a3a" stroke-width="2" fill="none"/>
<path d="M160 82 C152 46 160 20 172 8 C184 28 176 62 160 82 Z" fill="#3fae5a"/>
<path d="M122 84 h76 l-8 52 a8 8 0 0 1 -8 6 h-44 a8 8 0 0 1 -8 -6 z" fill="#e2774a"/>
<rect x="116" y="78" width="88" height="14" rx="5" fill="#f08c5a"/>
${face(160, 112, 1.15)}
<g fill="#ff6f8a">${[[70, 90, 1], [252, 104, 0.8], [96, 28, 0.6]].map(([x, y, s]) => `<path transform="translate(${String(x)} ${String(y)}) scale(${String(s)})" d="M0 6 C-12 -4 -6 -14 0 -7 C6 -14 12 -4 0 6 Z"/>`).join('')}</g>
${sparkle(40, 50, 7)}`;

const chat = `${sky('#dde8ff', '#f0e2ff')}
${shadow(98, 138, 54, 6)}${shadow(226, 142, 54, 6)}
<path d="M44 40 h108 a18 18 0 0 1 18 18 v38 a18 18 0 0 1 -18 18 h-74 l-18 18 v-18 h-16 a18 18 0 0 1 -18 -18 v-38 a18 18 0 0 1 18 -18 z" fill="#6cc3e8"/>
${face(98, 74, 1.1, '#1d3a5a')}
<path d="M176 62 h104 a18 18 0 0 1 18 18 v38 a18 18 0 0 1 -18 18 h-16 v18 l-18 -18 h-70 a18 18 0 0 1 -18 -18 v-38 a18 18 0 0 1 18 -18 z" fill="#ff8a5b"/>
${face(226, 98, 1.1)}
<path d="M138 10 h58 a12 12 0 0 1 12 12 v18 a12 12 0 0 1 -12 12 h-30 l-12 10 v-10 h-16 a12 12 0 0 1 -12 -12 v-18 a12 12 0 0 1 12 -12 z" fill="#ffc94a"/>
<g fill="#7a5a00"><circle cx="152" cy="31" r="4"/><circle cx="167" cy="31" r="4"/><circle cx="182" cy="31" r="4"/></g>
<g fill="#ff6f8a"><path transform="translate(292 34)" d="M0 6 C-12 -4 -6 -14 0 -7 C6 -14 12 -4 0 6 Z"/><path transform="translate(26 132) scale(.7)" d="M0 6 C-12 -4 -6 -14 0 -7 C6 -14 12 -4 0 6 Z"/></g>
${sparkle(250, 20, 7)}${sparkle(20, 24, 5)}`;

const cat = `${sky('#ffe8d6', '#ffcfc2')}
<g fill="#ff9f7a" opacity=".45">${[[40, 40, -20], [70, 78, 10], [280, 40, 15], [250, 84, -10]].map(([x, y, r]) => `<g transform="translate(${String(x)} ${String(y)}) rotate(${String(r)})"><ellipse cx="0" cy="4" rx="7" ry="6"/><circle cx="-7" cy="-5" r="3"/><circle cx="0" cy="-8" r="3"/><circle cx="7" cy="-5" r="3"/></g>`).join('')}</g>
<path d="M104 64 L112 18 L142 46 Z" fill="#ff9a3c"/><path d="M216 64 L208 18 L178 46 Z" fill="#ff9a3c"/>
<path d="M114 56 L118 30 L134 46 Z" fill="#ffc1b0"/><path d="M206 56 L202 30 L186 46 Z" fill="#ffc1b0"/>
<path d="M90 160 C90 90 110 42 160 42 C210 42 230 90 230 160 Z" fill="#ffad5a"/>
<path d="M140 46 l6 18 M160 44 v20 M180 46 l-6 18" stroke="#e07a2a" stroke-width="5" stroke-linecap="round"/>
<ellipse cx="160" cy="118" rx="40" ry="30" fill="#ffe2c8"/>
${face(160, 96, 1.5)}
<path d="M156 104 h8 l-4 4 z" fill="#ff6f8a"/>
<g stroke="#8a4a1a" stroke-width="1.8" stroke-linecap="round"><path d="M128 104 l-26 -4 M128 110 l-26 4 M192 104 l26 -4 M192 110 l26 4"/></g>
<ellipse cx="120" cy="156" rx="20" ry="12" fill="#ffad5a"/><ellipse cx="200" cy="156" rx="20" ry="12" fill="#ffad5a"/>
<path d="M114 150 v8 M122 150 v8 M194 150 v8 M202 150 v8" stroke="#e07a2a" stroke-width="2" stroke-linecap="round"/>
${shadow(272, 150, 24, 4)}
<circle cx="272" cy="130" r="20" fill="#8a6cff"/><path d="M256 122 q16 6 32 -4 M254 134 q18 8 36 -2 M262 114 q4 16 -2 34" stroke="#b9a6ff" stroke-width="2.5" fill="none"/>
<path d="M252 136 q-20 10 -30 20" stroke="#8a6cff" stroke-width="2.5" fill="none"/>
${sparkle(46, 120, 6)}`;

const music = `${sky('#d9f3ff', '#ffe0f3')}
${shadow(160, 146, 60, 7)}
<circle cx="160" cy="82" r="58" fill="#2a2440"/><circle cx="160" cy="82" r="48" fill="none" stroke="#4a4270" stroke-width="2"/><circle cx="160" cy="82" r="38" fill="none" stroke="#4a4270" stroke-width="2"/>
<path d="M118 52 a52 52 0 0 1 30 -20" stroke="#fff" stroke-opacity=".3" stroke-width="5" fill="none" stroke-linecap="round"/>
<circle cx="160" cy="82" r="26" fill="#ff8fb3"/>${face(160, 82, 0.9)}
<path d="M98 82 a62 62 0 0 1 124 0" stroke="#8a6cff" stroke-width="8" fill="none" stroke-linecap="round" transform="translate(0 -8)"/>
<rect x="86" y="66" width="20" height="34" rx="9" fill="#8a6cff"/><rect x="214" y="66" width="20" height="34" rx="9" fill="#8a6cff"/>
<rect x="92" y="72" width="8" height="22" rx="4" fill="#b9a6ff"/><rect x="220" y="72" width="8" height="22" rx="4" fill="#b9a6ff"/>
${[[46, 64, '#ff5d3b', -10], [270, 40, '#2fbf9f', 12], [262, 112, '#ffab2e', -6], [56, 122, '#6cc3e8', 8]].map(([x, y, c, r]) => `<g transform="rotate(${String(r)} ${String(x)} ${String(y)})" fill="${String(c)}"><ellipse cx="${String(x)}" cy="${String(y)}" rx="8" ry="6" transform="rotate(-20 ${String(x)} ${String(y)})"/><rect x="${String(Number(x) + 5)}" y="${String(Number(y) - 30)}" width="3.5" height="30"/><path d="M${String(Number(x) + 8.5)} ${String(Number(y) - 30)} q12 4 10 16 q-2 -8 -10 -8 z"/></g>`).join('')}
${sparkle(30, 30, 7)}${sparkle(296, 80, 6)}`;

const wrap = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(W)} ${String(H)}">${body}</svg>`;

/** Every built-in illustration. The first, `sea`, is the default. */
export const ILLUSTRATIONS: readonly Illustration[] = [
  { name: 'sea', label: 'Set sail', alt: 'Little sailing boats on a sunny sea', keywords: ['survey', 'sail', 'boat', 'ocean', 'sea', 'beach', 'cruise', 'voyage', 'general', 'welcome'], svg: sea },
  { name: 'stars', label: 'Five stars', alt: 'Smiling gold stars under a rainbow', keywords: ['feedback', 'review', 'rating', 'rate', 'satisfaction', 'satisfied', 'nps', 'recommend', 'opinion', 'experience', 'customer', 'service', 'score', 'happy'], svg: stars },
  { name: 'coffee', label: 'Coffee break', alt: 'A smiling coffee mug and a sprinkled donut', keywords: ['coffee', 'tea', 'drink', 'cafe', 'café', 'break', 'breakfast', 'morning', 'latte', 'espresso', 'brew'], svg: coffee },
  { name: 'rocket', label: 'Lift off', alt: 'A smiling rocket blasting past a ringed planet', keywords: ['space', 'planet', 'rocket', 'launch', 'astronaut', 'moon', 'star', 'science', 'product', 'feature', 'beta', 'startup', 'app', 'software', 'tech'], svg: rocket },
  { name: 'lighthouse', label: 'Lighthouse', alt: 'A lighthouse shining over the sea at dusk', keywords: ['story', 'adventure', 'lighthouse', 'keeper', 'harbour', 'harbor', 'mystery', 'night', 'storm', 'quest', 'tale'], svg: lighthouse },
  { name: 'party', label: 'Party time', alt: 'Balloons, bunting and confetti', keywords: ['party', 'event', 'celebrat', 'birthday', 'holiday', 'wedding', 'rsvp', 'invite', 'festival', 'anniversary', 'fun', 'christmas'], svg: party },
  { name: 'pizza', label: 'Snack time', alt: 'A smiling slice of pizza on a checked tablecloth', keywords: ['food', 'pizza', 'lunch', 'dinner', 'menu', 'recipe', 'restaurant', 'snack', 'eat', 'meal', 'cook', 'catering', 'diet'], svg: pizza },
  { name: 'balloon', label: 'Up and away', alt: 'A hot-air balloon floating over green hills', keywords: ['travel', 'trip', 'vacation', 'destination', 'flight', 'explore', 'journey', 'tour', 'hotel', 'weekend', 'getaway'], svg: balloon },
  { name: 'books', label: 'Study hall', alt: 'A stack of books with an apple and a pencil', keywords: ['quiz', 'learn', 'school', 'class', 'course', 'education', 'student', 'teacher', 'training', 'study', 'exam', 'test', 'lesson', 'workshop', 'book', 'reading'], svg: books },
  { name: 'plant', label: 'Grow', alt: 'A happy potted plant in the sunshine', keywords: ['health', 'wellbeing', 'wellness', 'mood', 'garden', 'nature', 'environment', 'green', 'habit', 'sleep', 'fitness', 'exercise', 'mental', 'grow', 'sustainab'], svg: plant },
  { name: 'chat', label: 'Team talk', alt: 'Three cheerful speech bubbles', keywords: ['team', 'work', 'meeting', 'office', 'employee', 'onboarding', 'colleague', 'retro', 'retrospective', 'manager', 'engagement', 'chat', 'community', 'communication', 'staff'], svg: chat },
  { name: 'cat', label: 'Pet pals', alt: 'A ginger cat peeking up next to a ball of yarn', keywords: ['pet', 'cat', 'dog', 'animal', 'kitten', 'puppy', 'vet', 'paw', 'adopt'], svg: cat },
  { name: 'music', label: 'Good vibes', alt: 'A smiling record wearing headphones, with music notes', keywords: ['music', 'song', 'concert', 'playlist', 'band', 'podcast', 'listen', 'album', 'radio', 'sing', 'gig', 'dance'], svg: music },
];

const BY_NAME = new Map(ILLUSTRATIONS.map((i) => [i.name, i]));
const urls = new Map<string, string>();

/** The illustration with this name, if there is one. */
export function illustration(name: string | undefined): Illustration | undefined {
  return name === undefined ? undefined : BY_NAME.get(name);
}

/** A `data:` URL for an illustration, cached. */
export function illustrationUrl(item: Illustration): string {
  let url = urls.get(item.name);
  if (url === undefined) {
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(wrap(item.svg))}`;
    urls.set(item.name, url);
  }
  return url;
}

/** What a survey's topic is read from when suggesting a cover. */
export interface CoverTopic {
  id?: string | number | undefined;
  title?: string | undefined;
  description?: string | undefined;
  mode?: string | undefined;
  /** Question texts, if known. */
  questions?: (string | undefined)[];
}

function words(text: string | undefined): string[] {
  return (text ?? '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

function hits(list: string[], keywords: string[]): number {
  // A keyword matches a whole word, or the start of a longer one ("planet" in "planets", "celebrat" in "celebration").
  return list.filter((w) => keywords.some((k) => w === k || (k.length >= 4 && w.startsWith(k)))).length;
}

/**
 * Illustrations that fit a survey, best first: words in the title count most, then the description, then question
 * text, and story mode leans towards the lighthouse. Surveys that match nothing get a varied but stable pick based
 * on their id or title, so a list of surveys doesn't show the same picture on every row. Always returns `count`.
 */
export function suggestCovers(topic: CoverTopic, count = 3): Illustration[] {
  const title = words(topic.title);
  const description = words(topic.description);
  const questions = (topic.questions ?? []).flatMap(words);
  const scored = ILLUSTRATIONS.map((item, order) => {
    let score = hits(title, item.keywords) * 4 + hits(description, item.keywords) * 2 + hits(questions, item.keywords);
    if (topic.mode === 'story' && item.name === 'lighthouse') {
      score += 3;
    }
    return { item, score, order };
  });
  const seed = hash(String(topic.id ?? topic.title ?? ''));
  const n = ILLUSTRATIONS.length;
  // Unmatched illustrations follow in an order rotated by the seed, so each survey gets its own fallback.
  scored.sort((a, b) => b.score - a.score || ((a.order - seed) % n + n) % n - ((b.order - seed) % n + n) % n);
  return scored.slice(0, count).map((s) => s.item);
}

function hash(text: string): number {
  let h = 0;
  for (const ch of text) {
    h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  }
  return h % ILLUSTRATIONS.length;
}

/** What to show for a survey: its own image, its named illustration, or the best suggestion for its topic. */
export function resolveCover(cover: Cover | undefined, topic: CoverTopic): { src: string; alt: string; illustration?: string; suggested: boolean } {
  if (cover?.src) {
    return { src: cover.src, alt: cover.alt ?? '', suggested: false };
  }
  const named = illustration(cover?.illustration);
  const [best] = suggestCovers(topic, 1);
  const item = named ?? best;
  if (item === undefined) {
    // Only reachable with an empty catalogue.
    return { src: '', alt: '', suggested: true };
  }
  return { src: illustrationUrl(item), alt: cover?.alt ?? item.alt, illustration: item.name, suggested: named === undefined };
}
