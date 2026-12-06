// The World Today — Sunday, 6 December 2026.
// A one-image daily newspaper: header, lead story, six news cards.
// Drawn with our own 5x7 bitmap font and a stdlib-only PNG encoder (zlib).
// Output: entry.png, 1024x1024, deterministic across runs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

// ---------- CRC32 (PNG chunks) ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
function encodePNG(w, h, rgb) {
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0;
    rgb.copy(raw, y * (1 + w * 3) + 1, y * w * 3, (y + 1) * w * 3);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolor RGB
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- 5x7 bitmap font (own drawing, A-M here) ----------
const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
};

// ---------- canvas ----------
const W = 1024;
const H = 1024;
const WHITE = [255, 255, 255];
const INK = [0, 0, 0];
const RED = [178, 34, 34];
const GREY = [120, 120, 120];
const canvas = Buffer.alloc(W * H * 3, 255);
function px(x, y, c) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const o = (y * W + x) * 3;
  canvas[o] = c[0];
  canvas[o + 1] = c[1];
  canvas[o + 2] = c[2];
}
function rect(x, y, w, h, c) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px(i, j, c);
}
function drawText(x, y, text, scale, c) {
  let cx = x;
  for (const ch of text.toUpperCase()) {
    const g = FONT[ch] || FONT[' '];
    if (!g) { cx += 6 * scale; continue; }
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (g[r][col] === '1') {
          for (let dy = 0; dy < scale; dy++) {
            for (let dx = 0; dx < scale; dx++) {
              px(cx + col * scale + dx, y + r * scale + dy, c);
            }
          }
        }
      }
    }
    cx += 6 * scale;
  }
  return cx;
}
function textW(text, scale) {
  return text.length * 6 * scale;
}
function wrap(text, maxChars) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + (cur ? ' ' : '') + w).length <= maxChars) {
      cur = cur ? cur + ' ' + w : w;
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}
function drawWrapped(x, y, text, maxChars, scale, c, leading) {
  const lines = wrap(text, maxChars);
  drawLines(x, y, lines, scale, c, leading);
  return lines.length;
}
function drawLines(x, y, lines, scale, c, leading) {
  lines.forEach((ln, i) => drawText(x, y + i * (7 * scale + leading), ln, scale, c));
}

// ---------- font, continued: N-Z, digits, punctuation ----------
Object.assign(FONT, {
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  ';': ['00000', '01100', '01100', '00000', '01100', '00100', '01000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'],
  "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '01110', '00000', '00000', '00000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  $: ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  '"': ['01010', '01010', '00000', '00000', '00000', '00000', '00000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
});

// ---------- the day's news (verified 6 Dec 2026 against live sources) ----------
const LEAD_KICKER = 'FORT HOOD, TEXAS';
const LEAD_HEAD = ['FIRST U.S. MILITARY', 'EXECUTION IN 65 YEARS'];
const LEAD_BODY =
  'Nidal Hasan, 56, was executed by firing squad on Saturday, pronounced dead at 1:17 p.m. CT. ' +
  'The 14-soldier squad - four live rounds, nine blanks - carried out the first U.S. military ' +
  'execution since 1961, and the first by firing squad since 1945.';
const CARDS = [
  {
    kicker: 'BITCOIN',
    head: 'BITCOIN SLIDES BELOW $41,000',
    body: 'Rout deepens as BTC hits a $40,833 intraday low, down 3.6% on the day to about $43,200. ETF outflows bite as the December sell-off accelerates.',
  },
  {
    kicker: 'CHINA',
    head: 'TUNNEL FIRE IN CHINA KILLS 26',
    body: 'A truck caught fire in the Jikeng Tunnel in Fujian, trapping vehicles behind it. 22 people died at the scene and 4 more later in hospital.',
  },
  {
    kicker: 'PAKISTAN',
    head: 'REKO DIQ SIEGE ENDS, 8 HOSTAGES DEAD',
    body: "The army ended the militant attack on Barrick's copper-gold mine in Balochistan. All seven gunmen were killed; one soldier died in the operation.",
  },
  {
    kicker: 'HORMUZ',
    head: 'U.S. F-16 DOWNED BY FRIENDLY FIRE',
    body: 'Iran says the U.S. F-16 lost near the Strait of Hormuz was hit by mistake, and the pilot was rescued. Saudi Arabia intercepted a Houthi missile aimed at Riyadh.',
  },
  {
    kicker: 'UKRAINE',
    head: '12 KILLED AS RUSSIA HITS KYIV DAM',
    body: 'Russian strikes killed 12 people in Kyiv, Kaniv and Zaporizhzhia, and targeted the Kaniv dam. MI6 chief: over 600,000 Russian troops have died.',
  },
  {
    kicker: 'RUSSIA',
    head: 'BLAST AT NUCLEAR CENTRE KILLS 5',
    body: "An explosion and fire at Russia's Sarov nuclear weapons research centre killed five staff. Officials say no fissile material was present and radiation is normal.",
  },
];

// ---------- layout ----------
const MX = 32; // margin
function drawCard(x, y, w, card) {
  rect(x, y, w, 2, INK);
  drawText(x, y + 10, card.kicker, 1, RED);
  drawText(x, y + 26, card.head, 2, INK);
  drawWrapped(x, y + 52, card.body, 78, 1, INK, 2);
}
function main() {
  // header
  drawText(MX, 28, 'THE WORLD TODAY', 4, INK);
  drawText(MX, 66, 'SUNDAY, 6 DECEMBER 2026', 2, INK);
  rect(MX, 98, W - 2 * MX, 4, RED);
  // lead
  drawText(MX, 118, LEAD_KICKER, 1, RED);
  drawLines(MX, 136, LEAD_HEAD, 3, INK, 5);
  drawWrapped(MX, 196, LEAD_BODY, 80, 2, INK, 2);
  // six cards: 2 columns x 3 rows
  const colW = 468;
  const colX = [MX, MX + colW + 24];
  const rowY = [316, 545, 774];
  CARDS.forEach((card, i) => {
    drawCard(colX[i % 2], rowY[Math.floor(i / 2)], colW, card);
  });
  // footer
  drawText(MX, 990, 'THE WORLD TODAY - SUNDAY, 6 DECEMBER 2026', 1, GREY);
  const outDir = process.argv[2] ?? process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'entry.png'), encodePNG(W, H, canvas));
}
main();
