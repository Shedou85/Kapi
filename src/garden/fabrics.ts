import { type CanvasTexture, DoubleSide, NoColorSpace } from 'three';
import { matte, paint, random } from './plants3d';

type Draw = (g: CanvasRenderingContext2D) => void;
const TAU = Math.PI * 2;
/** Raštas ir jo reljefas nupiešiami atskirai, bet tose pačiose vietose. */
const relief = (size: number, draw: Draw) => { const t = paint(size, size, draw); t.colorSpace = NoColorSpace; return t; };
const tile = <T extends CanvasTexture>(t: T, x: number, y: number) => { t.repeat.set(x, y); return t; };

const weave = (g: CanvasRenderingContext2D, size: number, strength: number) => {
  for (let i = 0; i < size * 22; i++) {
    const across = random() < 0.5, light = random() < 0.5;
    g.fillStyle = light ? `rgba(255,255,225,${strength})` : `rgba(0,14,0,${strength})`;
    g.fillRect(random() * size, random() * size, across ? 2 + random() * 5 : 1, across ? 1 : 2 + random() * 5);
  }
};
/** Lapo kontūras su gysla. */
function leafOutline(g: CanvasRenderingContext2D, x: number, y: number, length: number, turn: number) {
  g.save(); g.translate(x, y); g.rotate(turn);
  g.beginPath(); g.moveTo(0, 0);
  g.quadraticCurveTo(length * 0.36, -length * 0.45, 0, -length); g.quadraticCurveTo(-length * 0.36, -length * 0.45, 0, 0);
  g.moveTo(0, 0); g.lineTo(0, -length);
  for (const k of [0.3, 0.5, 0.7]) for (const s of [-1, 1]) { g.moveTo(0, -length * k); g.lineTo(s * length * 0.13, -length * (k + 0.14)); }
  g.stroke(); g.restore();
}
/** Tie patys lapai spalvai ir reljefui. Piešiami ir už krašto, kad siūlė nesimatytų. */
function leafPrint(size: number, count: number, line: number) {
  const spots = Array.from({ length: count }, () => [random() * size, random() * size, size * (0.16 + random() * 0.1), random() * TAU]);
  return (g: CanvasRenderingContext2D, style: string) => {
    g.strokeStyle = style; g.lineWidth = line;
    for (const [x, y, l, a] of spots) for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) leafOutline(g, x + dx, y + dy, l, a);
  };
}

export function createFabrics() {
  const denimLeaves = leafPrint(256, 9, 2.4), hatLeaves = leafPrint(512, 13, 4);
  const denimPaint = (g: CanvasRenderingContext2D, size: number) => {
    g.fillStyle = '#4c6b36'; g.fillRect(0, 0, size, size);
    weave(g, size, 0.075);
  };
  const denim = matte('#fff', {
    map: tile(paint(256, 256, (g) => { denimPaint(g, 256); denimLeaves(g, 'rgba(18,52,14,.30)'); }), 3, 2),
    bumpMap: tile(relief(256, (g) => { g.fillStyle = '#999'; g.fillRect(0, 0, 256, 256); weave(g, 256, 0.2); denimLeaves(g, 'rgba(30,30,30,.5)'); }), 3, 2),
    bumpScale: 1.6, roughness: 0.92,
  });
  /** Prisiūta detalė: užapvalinti kampai, tamsus kraštas ir auksinis dygsnis. */
  const sewn = (w: number, h: number, { round = 0.24, top = true } = {}) => {
    const k = 256, H = Math.round(k * h / w), r = k * round;
    const outline = (g: CanvasRenderingContext2D, inset: number) => { g.beginPath(); g.roundRect(inset, inset, k - inset * 2, H - inset * 2, [r * 0.2, r * 0.2, r, r]); };
    const map = paint(k, H, (g) => {
      outline(g, 1); g.save(); g.clip(); denimPaint(g, Math.max(k, H)); g.restore();
      outline(g, 4); g.strokeStyle = 'rgba(14,40,12,.55)'; g.lineWidth = 9; g.stroke();
      outline(g, 17); g.strokeStyle = '#dcc067'; g.lineWidth = 4.5; g.lineCap = 'round'; g.setLineDash([11, 9]); g.stroke();
      if (top) { g.beginPath(); g.moveTo(16, 38); g.lineTo(k - 16, 38); g.stroke(); }
    });
    return matte('#fff', { map, alphaTest: 0.5, roughness: 0.92, side: DoubleSide });
  };
  // Skrybėlės raštas eina ratu (x) ir nuo krašto į viršų (y); prie krašto – dygsniai.
  const hat = matte('#fff', {
    map: tile(paint(512, 512, (g) => {
      g.fillStyle = '#6a7f39'; g.fillRect(0, 0, 512, 512);
      weave(g, 512, 0.06);
      hatLeaves(g, 'rgba(48,78,20,.32)');
    }), 3, 1),
    bumpMap: tile(relief(512, (g) => { g.fillStyle = '#999'; g.fillRect(0, 0, 512, 512); weave(g, 512, 0.16); hatLeaves(g, 'rgba(20,20,20,.55)'); }), 3, 1),
    bumpScale: 2.2, roughness: 0.95, side: DoubleSide,
  });
  const linen = matte('#efdfbf', { bumpMap: tile(relief(128, (g) => { g.fillStyle = '#999'; g.fillRect(0, 0, 128, 128); weave(g, 128, 0.3); }), 5, 4), bumpScale: 1.2, roughness: 0.95 });
  const hairLines = (g: CanvasRenderingContext2D, base: string, colors: string[]) => {
    g.fillStyle = base; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 150; i++) { g.strokeStyle = colors[i % colors.length]; g.lineWidth = 0.8 + random() * 1.8; const x = random() * 128; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 5, 40, x - 5, 88, x, 128); g.stroke(); }
  };
  const hair = matte('#fff', {
    map: tile(paint(128, 128, (g) => hairLines(g, '#8a4a22', ['rgba(60,26,8,.6)', 'rgba(214,138,74,.55)', 'rgba(150,84,40,.6)'])), 2, 1),
    bumpMap: tile(relief(128, (g) => hairLines(g, '#888', ['rgba(0,0,0,.5)', 'rgba(255,255,255,.5)'])), 2, 1),
    bumpScale: 2, roughness: 0.48,
  });
  const tin = matte('#dfe5e6', {
    map: tile(paint(256, 256, (g) => {
      g.fillStyle = '#d5dadb'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 90; i++) { const x = random() * 256, y = random() * 256, r = 10 + random() * 26, shade = random() < 0.5 ? '255,255,255' : '120,132,138'; const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(${shade},.32)`); f.addColorStop(1, `rgba(${shade},0)`); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); }
    }), 2, 1),
    metalness: 0.45, roughness: 0.32, envMapIntensity: 2.4, side: DoubleSide,
  });
  return { denim, sewn, hat, linen, hair, tin };
}
