import './style.css';

// ---------------------------------------------------------------------------
// 8-bit palette: every colour drawn comes from the classic NES palette.
// ---------------------------------------------------------------------------
const C = {
  black: '#000000',
  white: '#FCFCFC',
  lgray: '#BCBCBC',
  gray: '#7C7C7C',
  red: '#F83800',
  dred: '#A81000',
  orange: '#FCA044',
  yellow: '#F8B800',
  lgreen: '#B8F818',
  green: '#00B800',
  cyan: '#3CBCFC',
  blue: '#0058F8',
  dblue: '#0000BC',
  purple: '#6844FC',
  magenta: '#D800CC',
  pink: '#F878F8',
} as const;

const LETTER_COLORS = [C.red, C.orange, C.yellow, C.lgreen, C.green, C.cyan, C.blue, C.purple, C.magenta, C.pink];

// ---------------------------------------------------------------------------
// 5x7 pixel font
// ---------------------------------------------------------------------------
const FONT: Record<string, string> = {
  A: '01110 10001 10001 11111 10001 10001 10001',
  B: '11110 10001 10001 11110 10001 10001 11110',
  C: '01110 10001 10000 10000 10000 10001 01110',
  D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111',
  F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01110 10001 10000 10111 10001 10001 01111',
  H: '10001 10001 10001 11111 10001 10001 10001',
  I: '01110 00100 00100 00100 00100 00100 01110',
  J: '00111 00010 00010 00010 00010 10010 01100',
  K: '10001 10010 10100 11000 10100 10010 10001',
  L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001',
  N: '10001 10001 11001 10101 10011 10001 10001',
  O: '01110 10001 10001 10001 10001 10001 01110',
  P: '11110 10001 10001 11110 10000 10000 10000',
  Q: '01110 10001 10001 10001 10101 10010 01101',
  R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110',
  T: '11111 00100 00100 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 10001 10001 01110',
  V: '10001 10001 10001 10001 10001 01010 00100',
  W: '10001 10001 10001 10101 10101 10101 01010',
  X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100',
  Z: '11111 00001 00010 00100 01000 10000 11111',
  '0': '01110 10001 10011 10101 11001 10001 01110',
  '1': '00100 01100 00100 00100 00100 00100 01110',
  '2': '01110 10001 00001 00010 00100 01000 11111',
  '3': '11111 00010 00100 00010 00001 10001 01110',
  '4': '00010 00110 01010 10010 11111 00010 00010',
  '5': '11111 10000 11110 00001 00001 10001 01110',
  '6': '00110 01000 10000 11110 10001 10001 01110',
  '7': '11111 00001 00010 00100 01000 01000 01000',
  '8': '01110 10001 10001 01110 10001 10001 01110',
  '9': '01110 10001 10001 01111 00001 00010 01100',
  '-': '00000 00000 00000 11111 00000 00000 00000',
  '+': '00000 00100 00100 11111 00100 00100 00000',
  '!': '00100 00100 00100 00100 00100 00000 00100',
  '/': '00001 00010 00010 00100 01000 01000 10000',
  ':': '00000 01100 01100 00000 01100 01100 00000',
  '.': '00000 00000 00000 00000 00000 01100 01100',
  ' ': '00000 00000 00000 00000 00000 00000 00000',
};
const GLYPHS: Record<string, string[]> = Object.fromEntries(
  Object.entries(FONT).map(([k, v]) => [k, v.split(' ')]),
);

// ---------------------------------------------------------------------------
// Sprites (original designs). '.' is transparent.
// ---------------------------------------------------------------------------
type Sprite = string[];

// Chunky round critter with a big eye and an alligator jaw. D is shading.
const CHOMPER_CLOSED: Sprite = [
  '....PPPPPP....',
  '..PPPPPPPPPP..',
  '.PPPPPPPWWWPP.',
  '.PPPPPPPWKKPP.',
  'PPPPPPPPWKKPPP',
  'PPPPPPPPPPPPPP',
  'PPPPPPPPPPPPPP',
  'DPPPPPPRRRRRRP',
  'DPPPPPPPPPPPPP',
  '.DDPPPPPPPPPP.',
  '..DDDPPPPPPP..',
];
const CHOMPER_OPEN: Sprite = [
  '....PPPPPP....',
  '..PPPPPPPPPP..',
  '.PPPPPPPWWWPP.',
  '.PPPPPPPWKKPP.',
  'PPPPPPPPWKKPPP',
  'PPPPPPPPPPPPPP',
  'PPPPPPPWPWPWPW',
  'DPPPPPRRRRRRR.',
  'DPPPPPRRRRRRR.',
  '.DDPPPPWPWPWPW',
  '..DDDPPPPPPP..',
];
const CHOMPER_FEET: Sprite[] = [
  ['...PP....PP...', '..PPP...PPP...'],
  ['....PP..PP....', '...PPP.PPP....'],
];

const SAUCER: Sprite = [
  '.....CCCC.....',
  '....CWWWWC....',
  '..HHHHHHHHHH..',
  '.HHHHHHHHHHHH.',
  'HHLHHLHHLHHLHH',
  '.HHHHHHHHHHHH.',
  '...HH....HH...',
];

const CRITTER: Sprite[] = [
  [
    '..GGGG..',
    '.GGGGGG.',
    'GGWWWWGG',
    'GGWKKWGG',
    'GGWWWWGG',
    '.GGGGGG.',
    '.G.GG.G.',
    'G..GG..G',
  ],
  [
    '..GGGG..',
    '.GGGGGG.',
    'GGWWWWGG',
    'GGWWKKGG',
    'GGWWWWGG',
    '.GGGGGG.',
    '.G.GG.G.',
    '.G.GG.G.',
  ],
];

// Wispy ghost body with a swishing tail (2 frames). D is shading.
const GHOST_HEAD = [
  '....BBBB....',
  '..BBBBBBBB..',
  '.BBBBBBBBBB.',
  'BBBBBBBBBBBB',
  'BBBBBBBBBBBB',
  'BBBBBBBBBBBB',
  'BBBBBBBBBBBB',
  'BBBBBBBBBBBB',
  'DBBBBBBBBBBD',
];
const GHOST: Sprite[] = [
  [...GHOST_HEAD, '.DBBBBBBBBD.', '..DBBBBBBD..', '....DBBBD...', '.....DBBD...', '......DDD...'],
  [...GHOST_HEAD, '.DBBBBBBBBD.', '..DBBBBBBD..', '...DBBBD....', '...DBBD.....', '...DDD......'],
];
// Faces drawn over the body. M is the mouth (turns green before vomiting).
const GHOST_FACES: Record<string, Sprite> = {
  grump: ['', '', '', '..KK....KK..', '...KK..KK...', '..WK....WK..', '..KK....KK..', '....MMMM....', '...M....M...'],
  cyclops: ['', '', '', '....KKKK....', '...KWWWWK...', '...KWKKWK...', '...KWWWWK...', '....KKKK....', '....MMMM....'],
  grin: ['', '', '', '', '..KK....KK..', '..KW....KW..', '............', '..M......M..', '...MMMMMM...'],
};

// Big corn ball power-up. O is a kernel.
const CORN: Sprite = [
  '....YYYY....',
  '..YYOYYOYY..',
  '.YWWYYYYOYY.',
  '.YWYYOYYYYY.',
  'YYYYYYYOYYOY',
  'YOYYOYYYYYYY',
  'YYYYYYOYYOYY',
  'YYOYYYYYYYYY',
  '.YYYYOYYOYY.',
  '.YYOYYYYYYY.',
  '..YYYYOYYY..',
  '....YYYY....',
];
const POWER_TIME = 40;

const BOLT: Sprite[] = [
  ['Y.', '.Y', 'Y.', '.Y', 'W.'],
  ['.Y', 'Y.', '.Y', 'Y.', '.W'],
];

// ---------------------------------------------------------------------------
// Canvas setup
// ---------------------------------------------------------------------------
const W = 256;
let H = 224;
const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

function resize() {
  const aspect = window.innerHeight / window.innerWidth;
  H = Math.max(200, Math.min(560, Math.round(W * aspect)));
  canvas.width = W;
  canvas.height = H;
  let scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  if (scale >= 2) scale = Math.floor(scale);
  canvas.style.width = `${W * scale}px`;
  canvas.style.height = `${H * scale}px`;
  ctx.imageSmoothingEnabled = false;
}
window.addEventListener('resize', resize);
resize();

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function drawSprite(s: Sprite, map: Record<string, string>, x: number, y: number, flip = false) {
  const w = Math.max(...s.map((r) => r.length));
  x = Math.round(x);
  y = Math.round(y);
  for (let r = 0; r < s.length; r++) {
    const row = s[r];
    for (let c = 0; c < w; c++) {
      const col = map[row[c]];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(flip ? x + (w - 1 - c) : x + c, y + r, 1, 1);
    }
  }
}

function textWidth(str: string, scale = 1) {
  return str.length * 6 * scale - scale;
}

function drawText(str: string, x: number, y: number, color: string, scale = 1) {
  ctx.fillStyle = color;
  x = Math.round(x);
  y = Math.round(y);
  for (let i = 0; i < str.length; i++) {
    const g = GLYPHS[str[i]] ?? GLYPHS[' '];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (g[r][c] === '1') ctx.fillRect(x + (i * 6 + c) * scale, y + r * scale, scale, scale);
      }
    }
  }
}

function drawTextCentered(str: string, y: number, color: string, scale = 1) {
  drawText(str, (W - textWidth(str, scale)) / 2, y, color, scale);
}

// ---------------------------------------------------------------------------
// Sound: tiny square-wave blips, only after the visitor interacts.
// ---------------------------------------------------------------------------
let audio: AudioContext | null = null;
let soundOn = true;

function initAudio() {
  if (audio) return;
  try {
    audio = new AudioContext();
  } catch {
    audio = null;
  }
}

function tone(f0: number, f1: number, dur: number, type: OscillatorType = 'square', vol = 0.04) {
  if (!audio || !soundOn) return;
  const t = audio.currentTime;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + dur);
}

function noise(dur: number, vol = 0.05) {
  if (!audio || !soundOn) return;
  const len = Math.floor(audio.sampleRate * dur);
  const buf = audio.createBuffer(1, len, audio.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audio.createBufferSource();
  const g = audio.createGain();
  g.gain.value = vol;
  src.buffer = buf;
  src.connect(g).connect(audio.destination);
  src.start();
}

let chompPitch = false;
let lastChomp = 0;
const sfx = {
  chomp() {
    const now = performance.now();
    if (now - lastChomp < 60) return;
    lastChomp = now;
    chompPitch = !chompPitch;
    tone(chompPitch ? 520 : 390, chompPitch ? 700 : 300, 0.06);
  },
  shoot: () => tone(1200, 180, 0.12, 'square', 0.02),
  boom: () => noise(0.12, 0.04),
  stun: () => tone(300, 60, 0.35, 'sawtooth', 0.04),
  vomit: () => {
    tone(160, 50, 0.4, 'sawtooth', 0.05);
    noise(0.3, 0.03);
  },
  gulp: () => {
    tone(400, 900, 0.08);
    setTimeout(() => tone(600, 1300, 0.1), 80);
  },
  fanfare: (good: boolean) => {
    const notes = good ? [523, 659, 784, 1047] : [392, 330, 262, 196];
    notes.forEach((n, i) => setTimeout(() => tone(n, n, 0.14, 'square', 0.04), i * 130));
  },
};

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------
const NAME = ['FRANCESC', 'NAVARRO'];
const B = 4; // size of one name pixel
const LINE_GAP = 10;
const NAME_HEIGHT = 7 * B * NAME.length + LINE_GAP * (NAME.length - 1);
const nameTop = () => Math.round(H * 0.47 - NAME_HEIGHT / 2);
const HUD_H = 14;

interface Brick { x: number; y: number; color: string; alive: boolean; delay: number }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string }
interface Bolt { x: number; y: number; vy: number }
interface Saucer { x: number; vx: number; lane: number; phase: number; cd: number; hull: string }
interface Critter { x: number; y: number; vx: number; vy: number; color: string; phase: number; dead: number }
interface Popup { x: number; y: number; text: string; color: string; life: number }
interface Star { x: number; y: number; speed: number; twinkle: number }

let bricks: Brick[] = [];
let particles: Particle[] = [];
let bolts: Bolt[] = [];
let popups: Popup[] = [];

interface Ghost {
  x: number; y: number; phase: number; cd: number; retch: number;
  face: keyof typeof GHOST_FACES; color: string; speed: number; reach: number; rest: [number, number];
}
const RETCH_TIME = 1; // green warning before the vomit, so players can dodge
const ghosts: Ghost[] = [
  // Grump: fastest chaser.
  { x: 10, y: 120, phase: 0, cd: 3, retch: 0, face: 'grump', color: C.purple, speed: 14, reach: 60, rest: [6, 9] },
  // Cyclops: vomits most often.
  { x: W - 22, y: 160, phase: 3, cd: 4, retch: 0, face: 'cyclops', color: C.white, speed: 9, reach: 70, rest: [4, 6] },
  // Grinner: slow, long reach.
  { x: W / 2, y: 200, phase: 5, cd: 5, retch: 0, face: 'grin', color: C.blue, speed: 6, reach: 90, rest: [6, 9] },
];
let goo: Particle[] = [];
let corn: { x: number; y: number }[] = [];
let round = 1;
let roundTime = 0;
let landedAt = 0;
let state: 'building' | 'playing' | 'over' = 'building';
let overTimer = 0;
let overText = '';
let overColor: string = C.white;
const score = { you: 0, aliens: 0 };
const wins = { you: 0, aliens: 0 };
let time = 0;

const chomper = {
  x: W / 2 - 6,
  y: 0,
  dir: 1,
  moving: false,
  anim: 0,
  stunned: 0,
  dead: false,
  power: 0, // seconds of invincibility left
  ai: true,
  idle: 99,
  target: null as Brick | null,
};

const saucers: Saucer[] = [
  { x: 20, vx: 34, lane: 0, phase: 0, cd: 1, hull: C.blue },
  { x: 120, vx: -26, lane: 1, phase: 2, cd: 1.6, hull: C.magenta },
  { x: 210, vx: 42, lane: 0, phase: 4, cd: 2.2, hull: C.orange },
];

const CRITTER_COLORS = [C.lgreen, C.purple, C.cyan, C.red];
const critters: Critter[] = CRITTER_COLORS.map((color, i) => spawnCritter(color, i));

function spawnCritter(color: string, i = Math.floor(Math.random() * 4)): Critter {
  const fromLeft = i % 2 === 0;
  return {
    x: fromLeft ? -8 : W,
    y: rand(HUD_H + 30, H - 40),
    vx: (fromLeft ? 1 : -1) * rand(14, 28),
    vy: rand(-12, 12),
    color,
    phase: rand(0, 6),
    dead: 0,
  };
}

const stars: Star[] = Array.from({ length: 50 }, () => ({
  x: rand(0, W),
  y: rand(0, 420),
  speed: rand(2, 10),
  twinkle: rand(0, 6),
}));

function buildName() {
  bricks = [];
  let letterIndex = 0;
  NAME.forEach((word, line) => {
    const cols = word.length * 6 - 1;
    const x0 = Math.floor((W - cols * B) / 2);
    const y0 = line * (7 * B + LINE_GAP);
    [...word].forEach((ch, i) => {
      const g = GLYPHS[ch];
      const color = LETTER_COLORS[letterIndex++ % LETTER_COLORS.length];
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 5; c++) {
          if (g[r][c] !== '1') continue;
          const col = i * 6 + c;
          bricks.push({
            x: x0 + col * B,
            y: y0 + r * B,
            color,
            alive: true,
            delay: col * 0.025 + line * 0.3 + (6 - r) * 0.02,
          });
        }
      }
    });
  });
  landedAt = Math.max(...bricks.map((b) => b.delay)) + DROP_TIME;
}

const DROP_TIME = 0.35;
const brickReady = (b: Brick) => b.alive && roundTime - b.delay >= DROP_TIME;
const brickY = (b: Brick) => nameTop() + b.y;

function startRound() {
  score.you = 0;
  score.aliens = 0;
  roundTime = 0;
  state = 'building';
  bolts = [];
  chomper.target = null;
  chomper.dead = false;
  chomper.stunned = 0;
  goo = [];
  chomper.power = 0;
  const cornTop = nameTop() + NAME_HEIGHT + 16;
  corn = [0, 1].map(() => ({ x: rand(16, W - 28), y: rand(cornTop, Math.max(cornTop, H - 44)) }));
  buildName();
}

function explode(x: number, y: number, color: string, n = 4, speed = 40) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2);
    const s = rand(speed * 0.4, speed);
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: rand(0.3, 0.7), color });
  }
}

function popup(x: number, y: number, text: string, color: string) {
  popups.push({ x, y, text, color, life: 0.8 });
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
const keys = new Set<string>();
let pointer: { x: number; y: number } | null = null;

function noteInput() {
  initAudio();
  if (audio?.state === 'suspended') void audio.resume();
  chomper.ai = false;
  chomper.idle = 0;
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'm') {
    initAudio();
    soundOn = !soundOn;
    return;
  }
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
    e.preventDefault();
    keys.add(k);
    noteInput();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

function toLogical(e: PointerEvent) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}

canvas.addEventListener('pointerdown', (e) => {
  const p = toLogical(e);
  // Tapping the sound label toggles sound.
  if (p.y > H - 14 && p.x > W - 52) {
    initAudio();
    soundOn = !soundOn;
    return;
  }
  canvas.setPointerCapture(e.pointerId);
  pointer = p;
  noteInput();
});
canvas.addEventListener('pointermove', (e) => {
  if (pointer) {
    pointer = toLogical(e);
    chomper.idle = 0;
  }
});
const endPointer = () => (pointer = null);
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

// ---------------------------------------------------------------------------
// Update
// ---------------------------------------------------------------------------
const CHOMPER_W = 14;
const CHOMPER_H = 13;
const CHOMPER_SPEED = 72;

function nearestBrick(): Brick | null {
  let best: Brick | null = null;
  let bestD = Infinity;
  const cx = chomper.x + 6;
  const cy = chomper.y + 6;
  for (const b of bricks) {
    if (!brickReady(b)) continue;
    const d = (b.x - cx) ** 2 + (brickY(b) - cy) ** 2;
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

function updateChomper(dt: number) {
  const minY = HUD_H + 26;
  const maxY = H - CHOMPER_H - 14;
  if (chomper.y === 0) chomper.y = maxY - 10;

  chomper.idle += dt;
  chomper.power = Math.max(0, chomper.power - dt);
  if (chomper.idle > 4 && !pointer && keys.size === 0) chomper.ai = true;

  let dx = 0;
  let dy = 0;
  if (chomper.dead) {
    // no movement
  } else if (chomper.stunned > 0) {
    chomper.stunned -= dt;
  } else if (keys.size > 0) {
    if (keys.has('arrowleft') || keys.has('a')) dx -= 1;
    if (keys.has('arrowright') || keys.has('d')) dx += 1;
    if (keys.has('arrowup') || keys.has('w')) dy -= 1;
    if (keys.has('arrowdown') || keys.has('s')) dy += 1;
  } else {
    let tx: number | null = null;
    let ty = 0;
    if (pointer) {
      tx = pointer.x;
      ty = pointer.y;
    } else if (chomper.ai && state === 'playing') {
      if (!chomper.target || !chomper.target.alive) chomper.target = nearestBrick();
      if (chomper.target) {
        tx = chomper.target.x + 2;
        ty = brickY(chomper.target) + 2;
      }
    }
    if (tx !== null) {
      const ddx = tx - (chomper.x + 6);
      const ddy = ty - (chomper.y + 6);
      const d = Math.hypot(ddx, ddy);
      if (d > 2) {
        dx = ddx / d;
        dy = ddy / d;
      }
    }
  }

  const len = Math.hypot(dx, dy);
  chomper.moving = len > 0.01;
  if (chomper.moving) {
    const speed = CHOMPER_SPEED * (chomper.ai ? 0.5 : 1);
    chomper.x += (dx / len) * speed * dt;
    chomper.y += (dy / len) * speed * dt;
    if (Math.abs(dx) > 0.2) chomper.dir = dx > 0 ? 1 : -1;
    chomper.anim += dt;
  }
  chomper.x = clamp(chomper.x, 0, W - CHOMPER_W);
  chomper.y = clamp(chomper.y, minY, maxY);

  if (state !== 'playing' || chomper.stunned > 0 || chomper.dead) return;

  // Eat name pixels under the chomper.
  const x0 = chomper.x + 1;
  const x1 = chomper.x + CHOMPER_W - 1;
  const y0 = chomper.y + 1;
  const y1 = chomper.y + CHOMPER_H - 2;
  for (const b of bricks) {
    if (!brickReady(b)) continue;
    const bx = b.x + 1.5;
    const by = brickY(b) + 1.5;
    if (bx >= x0 && bx <= x1 && by >= y0 && by <= y1) {
      b.alive = false;
      score.you += 10;
      explode(bx, by, b.color, 2, 25);
      sfx.chomp();
    }
  }

  // Corn balls make the chomper invincible.
  for (const c of corn) {
    if (c.x + 11 > x0 && c.x + 1 < x1 && c.y + 11 > y0 && c.y + 1 < y1) {
      explode(c.x + 6, c.y + 6, C.yellow, 14, 55);
      c.y = -99; // eaten; filtered below
      chomper.power = POWER_TIME;
      popup(chomper.x - 8, chomper.y - 8, 'POWER!', C.yellow);
      sfx.gulp();
    }
  }
  corn = corn.filter((c) => c.y > 0);

  // Gobble wandering critters for a bonus.
  for (const cr of critters) {
    if (cr.dead > 0) continue;
    if (cr.x + 7 > x0 && cr.x + 1 < x1 && cr.y + 7 > y0 && cr.y + 1 < y1) {
      cr.dead = 4;
      score.you += 50;
      explode(cr.x + 4, cr.y + 4, cr.color, 10, 60);
      popup(cr.x, cr.y - 4, '+50', C.white);
      sfx.gulp();
    }
  }
}

function updateSaucers(dt: number) {
  const speedUp = 1 + (round - 1) * 0.15;
  for (const s of saucers) {
    s.x += s.vx * speedUp * dt;
    if (s.x < 2) {
      s.x = 2;
      s.vx = Math.abs(s.vx);
    } else if (s.x > W - 16) {
      s.x = W - 16;
      s.vx = -Math.abs(s.vx);
    }
    if (state !== 'playing') continue;
    s.cd -= dt;
    if (s.cd > 0) continue;
    const cx = s.x + 7;
    const below = bricks.some((b) => brickReady(b) && Math.abs(b.x + 1.5 - cx) < 4);
    if (below || Math.random() < 0.15) {
      bolts.push({ x: Math.round(cx) - 1, y: saucerY(s) + 7, vy: 110 });
      s.cd = rand(0.5, 1.4) / speedUp;
      sfx.shoot();
    } else {
      s.cd = 0.15;
    }
  }
}

const saucerY = (s: Saucer) => HUD_H + 4 + s.lane * 9 + Math.sin(time * 2 + s.phase) * 2;

function updateBolts(dt: number) {
  for (const bolt of bolts) {
    bolt.y += bolt.vy * dt;
    let hit = false;
    for (const b of bricks) {
      if (!brickReady(b)) continue;
      const by = brickY(b);
      if (bolt.x + 1 >= b.x && bolt.x <= b.x + 3 && bolt.y + 5 >= by && bolt.y <= by + 3) {
        b.alive = false;
        score.aliens += 10;
        explode(b.x + 1.5, by + 1.5, b.color, 5, 45);
        sfx.boom();
        hit = true;
        break;
      }
    }
    if (
      !hit &&
      chomper.stunned <= 0 &&
      chomper.power <= 0 &&
      bolt.x + 1 >= chomper.x + 1 &&
      bolt.x <= chomper.x + CHOMPER_W - 1 &&
      bolt.y + 5 >= chomper.y &&
      bolt.y <= chomper.y + CHOMPER_H
    ) {
      chomper.stunned = 1.2;
      explode(bolt.x, bolt.y + 3, C.yellow, 6, 50);
      popup(chomper.x - 4, chomper.y - 8, 'ZAP!', C.yellow);
      sfx.stun();
      hit = true;
    }
    if (hit) bolt.y = Infinity;
  }
  bolts = bolts.filter((b) => b.y < H);
}

function updateGhosts(dt: number) {
  const cx = chomper.x + 6;
  const cy = chomper.y + 6;
  for (const g of ghosts) {
    // Drift slowly towards the chomper, bobbing.
    const dx = cx - (g.x + 6);
    const dy = cy - (g.y + 7);
    const d = Math.hypot(dx, dy) || 1;
    if (g.retch <= 0) {
      g.x += (dx / d) * g.speed * dt;
      g.y += (dy / d) * g.speed * dt + Math.sin(time * 2 + g.phase) * 8 * dt;
    }
    g.x = clamp(g.x, 0, W - 12);
    g.y = clamp(g.y, HUD_H + 20, H - 28);

    if (state !== 'playing' || chomper.dead) continue;
    if (g.retch > 0) {
      g.retch -= dt;
      if (g.retch <= 0) {
        // Spew a fan of radioactive goo towards the chomper.
        for (let i = 0; i < 14; i++) {
          const s = rand(45, 80);
          const a = Math.atan2(dy, dx) + rand(-0.45, 0.45);
          goo.push({ x: g.x + 6, y: g.y + 8, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 15, life: rand(1, 1.6), color: i % 3 ? C.lgreen : C.green });
        }
        g.cd = rand(...g.rest);
        sfx.vomit();
      }
    } else if ((g.cd -= dt) <= 0 && d < g.reach) {
      g.retch = RETCH_TIME;
    }
  }

  for (const p of goo) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 60 * dt;
    p.life -= dt;
    if (
      !chomper.dead &&
      !chomper.ai && // the demo chomper is immune, so visitors see the name get eaten
      chomper.power <= 0 &&
      state === 'playing' &&
      p.x >= chomper.x + 1 && p.x <= chomper.x + CHOMPER_W - 1 &&
      p.y >= chomper.y && p.y <= chomper.y + CHOMPER_H
    ) {
      chomper.dead = true;
      explode(cx, cy, C.pink, 24, 70);
      explode(cx, cy, C.lgreen, 12, 50);
      sfx.boom();
      sfx.stun();
    }
  }
  goo = goo.filter((p) => p.life > 0 && p.y < H);
}

function updateCritters(dt: number) {
  for (const cr of critters) {
    if (cr.dead > 0) {
      cr.dead -= dt;
      if (cr.dead <= 0) Object.assign(cr, spawnCritter(cr.color));
      continue;
    }
    cr.x += cr.vx * dt;
    cr.y += (cr.vy + Math.sin(time * 3 + cr.phase) * 10) * dt;
    if (Math.random() < dt * 0.4) cr.vy = rand(-14, 14);
    if (cr.x < 0 && cr.vx < 0) cr.vx = Math.abs(cr.vx);
    if (cr.x > W - 8 && cr.vx > 0) cr.vx = -Math.abs(cr.vx);
    if (cr.y < HUD_H + 22) {
      cr.y = HUD_H + 22;
      cr.vy = Math.abs(cr.vy);
    }
    if (cr.y > H - 24) {
      cr.y = H - 24;
      cr.vy = -Math.abs(cr.vy);
    }
  }
}

function update(dt: number) {
  time += dt;
  roundTime += dt;

  for (const s of stars) {
    s.y += s.speed * dt;
    if (s.y > H) {
      s.y = 0;
      s.x = rand(0, W);
    }
  }

  if (state === 'building' && roundTime >= landedAt) state = 'playing';

  updateChomper(dt);
  updateSaucers(dt);
  updateBolts(dt);
  updateCritters(dt);
  updateGhosts(dt);

  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 90 * dt;
    p.life -= dt;
  }
  particles = particles.filter((p) => p.life > 0);
  for (const p of popups) {
    p.y -= 14 * dt;
    p.life -= dt;
  }
  popups = popups.filter((p) => p.life > 0);

  if (state === 'playing' && chomper.dead) {
    state = 'over';
    overTimer = 3.2;
    wins.aliens++;
    overText = 'NUKED!';
    overColor = C.lgreen;
    sfx.fanfare(false);
  } else if (state === 'playing' && !bricks.some((b) => b.alive)) {
    state = 'over';
    overTimer = 3.2;
    if (score.you > score.aliens) {
      wins.you++;
      overText = 'YOU WIN!';
      overColor = C.pink;
    } else if (score.aliens > score.you) {
      wins.aliens++;
      overText = 'ALIENS WIN!';
      overColor = C.lgreen;
    } else {
      overText = 'TIE!';
      overColor = C.white;
    }
    sfx.fanfare(score.you >= score.aliens);
  }
  if (state === 'over') {
    overTimer -= dt;
    if (overTimer <= 0) {
      round++;
      startRound();
    }
  }
}

// ---------------------------------------------------------------------------
// Draw
// ---------------------------------------------------------------------------
const pad = (n: number) => String(n).padStart(4, '0');

function draw() {
  ctx.fillStyle = C.black;
  ctx.fillRect(0, 0, W, H);

  for (const s of stars) {
    const bright = Math.sin(time * 2 + s.twinkle) > 0.6;
    ctx.fillStyle = s.speed > 7 ? (bright ? C.white : C.lgray) : bright ? C.lgray : C.gray;
    ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
  }

  // Name pixels (dropping in at the start of a round).
  const top = nameTop();
  for (const b of bricks) {
    if (!b.alive) continue;
    const age = roundTime - b.delay;
    if (age < 0) continue;
    const off = age < DROP_TIME ? -(1 - age / DROP_TIME) * 50 : 0;
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, Math.round(top + b.y + off), B - 1, B - 1);
  }

  for (const p of particles) {
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
  }

  for (const cr of critters) {
    if (cr.dead > 0) continue;
    const frame = CRITTER[Math.floor(time * 4 + cr.phase) % 2];
    drawSprite(frame, { G: cr.color, W: C.white, K: C.black }, cr.x, cr.y, cr.vx < 0);
  }

  for (const bolt of bolts) {
    drawSprite(BOLT[Math.floor(time * 12) % 2], { Y: C.yellow, W: C.white }, bolt.x, bolt.y);
  }

  for (const s of saucers) {
    const blink = Math.floor(time * 6 + s.phase) % 2 === 0;
    drawSprite(
      SAUCER,
      { C: C.cyan, W: C.white, H: s.hull, L: blink ? C.yellow : C.red },
      s.x,
      saucerY(s),
    );
  }

  for (const c of corn) {
    drawSprite(CORN, { Y: C.yellow, O: C.orange, W: C.white }, c.x, c.y + Math.round(Math.sin(time * 3 + c.x) * 1.5));
  }

  for (const g of ghosts) {
    const retching = g.retch > 0;
    const body = retching && Math.floor(time * 12) % 2 === 0 ? C.lgreen : g.color;
    const shade = g.color === C.white ? C.lgray : C.dblue;
    const flip = g.x + 6 > chomper.x + 7;
    const frame = GHOST[Math.floor(time * 4 + g.phase) % 2];
    drawSprite(frame, { B: body, D: shade }, g.x, g.y, flip);
    drawSprite(GHOST_FACES[g.face], { K: C.black, W: C.white, M: retching ? C.green : C.black }, g.x, g.y, flip);
  }
  for (const p of goo) {
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
  }

  // Chomper (blinks grey while stunned).
  const stunned = chomper.stunned > 0;
  if (!chomper.dead && (!stunned || Math.floor(time * 10) % 2 === 0)) {
    const open = chomper.moving && !stunned && Math.floor(chomper.anim * 8) % 2 === 0;
    // Powered: flash yellow, slower in the last 3 seconds as a warning.
    const flashRate = chomper.power > 3 ? 10 : 4;
    const powered = chomper.power > 0 && Math.floor(time * flashRate) % 2 === 0;
    const body = stunned ? C.lgray : powered ? C.yellow : C.pink;
    const map = { P: body, D: stunned ? C.gray : C.magenta, W: C.white, K: C.black, R: C.dred };
    const flip = chomper.dir < 0;
    drawSprite(open ? CHOMPER_OPEN : CHOMPER_CLOSED, map, chomper.x, chomper.y, flip);
    const feet = CHOMPER_FEET[chomper.moving ? Math.floor(chomper.anim * 8) % 2 : 0];
    drawSprite(feet, map, chomper.x, chomper.y + 11, flip);
  }

  for (const p of popups) drawText(p.text, p.x, p.y, p.color);

  // HUD
  drawText(`YOU ${pad(score.you)}`, 4, 4, C.pink);
  const alienLabel = `${pad(score.aliens)} ALIENS`;
  drawText(alienLabel, W - 4 - textWidth(alienLabel), 4, C.lgreen);
  drawTextCentered(`${wins.you}-${wins.aliens}`, 4, C.white);

  if (chomper.power > 0) {
    drawText(`INVINCIBLE ${Math.ceil(chomper.power)}`, 4, H - 10, C.yellow);
  } else {
    const hint = chomper.ai ? 'DEMO: ARROWS/WASD/DRAG' : 'EAT THE NAME FIRST!';
    if (!chomper.ai || Math.floor(time * 2) % 2 === 0) drawText(hint, 4, H - 10, C.lgray);
  }
  const snd = soundOn ? 'SND:ON' : 'SND:OFF';
  drawText(snd, W - 4 - textWidth(snd), H - 10, soundOn ? C.cyan : C.gray);

  if (state === 'building' && roundTime < landedAt) {
    drawTextCentered(`ROUND ${round}`, top + NAME_HEIGHT + 16, C.white);
  }
  if (state === 'over') {
    ctx.fillStyle = C.black;
    const w = textWidth(overText, 2) + 12;
    ctx.fillRect((W - w) / 2, Math.round(H * 0.47 - 12), w, 24);
    drawTextCentered(overText, Math.round(H * 0.47 - 7), overColor, 2);
  }
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
startRound();
let last = performance.now();
function frame(now: number) {
  // rAF timestamps can predate `last`; a negative dt makes time < 0 and breaks frame indexing.
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
