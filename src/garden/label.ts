import { CanvasTexture, CylinderGeometry, Group, SRGBColorSpace } from 'three';
import type { GardenPlant } from './brain';
import { matte, solid } from './plants3d';

const W = 980, H = 520, ANGLE = 2.1;
const COLORS = { ok: '#3f8216', settling: '#22749f', dry: '#c65404', hot: '#c65404', offline: '#6b655a' };

/** Etiketė, apgaubianti vazono priekį: pavadinimas ir drėgmė. */
export function createLabel() {
  const group = new Group(), canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const face = matte('#fff', { map, transparent: true, roughness: 0.85, emissive: '#fff', emissiveMap: map, emissiveIntensity: 0.22 });
  // Vazono sienelė platėja į viršų, todėl etiketė yra nupjauto kūgio dalis (žr. bigPot).
  const mesh = solid(group, new CylinderGeometry(0.249, 0.202, 0.26, 32, 1, true, -ANGLE / 2, ANGLE), face, 0, 0.165);
  mesh.castShadow = false;
  // Lapų šešėliai ant raidžių trukdytų skaityti.
  mesh.receiveShadow = false;
  return {
    group,
    draw({ name, moisture, status }: GardenPlant) {
      const g = canvas.getContext('2d')!;
      g.clearRect(0, 0, W, H);
      g.beginPath(); g.roundRect(6, 6, W - 12, H - 12, 60);
      g.fillStyle = '#fbeccb'; g.fill();
      g.lineWidth = 12; g.strokeStyle = COLORS[status]; g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2b2414';

      const room = W - 130;
      const width = (text: string, size: number) => { g.font = `800 ${size}px Nunito, sans-serif`; return g.measureText(text).width; };
      const lines = split(name, (text) => width(text, 150) <= room);
      let size = lines.length > 1 ? 118 : 150;
      while (size > 92 && lines.some((l) => width(l, size) > room)) size -= 4;
      const fitted = lines.map((line) => {
        let text = line;
        while (width(text, size) > room && text.length > 2) text = `${text.replace(/…$/, '').slice(0, -1).trimEnd()}…`;
        return text;
      });
      if (fitted.length > 1) fitted.forEach((l, i) => g.fillText(l, W / 2, 92 + i * 116));
      else g.fillText(fitted[0], W / 2, 150);
      g.fillStyle = COLORS[status];
      g.font = `900 ${fitted.length > 1 ? 190 : 230}px Nunito, sans-serif`;
      g.fillText(moisture === null ? '–' : `${Math.round(moisture)} %`, W / 2, fitted.length > 1 ? 398 : 358);
      map.needsUpdate = true;
    },
  };
}

/** Netelpantį pavadinimą perskiria ties tarpu, arčiausiai vidurio. */
export function split(name: string, fits: (text: string) => boolean): string[] {
  if (fits(name)) return [name];
  const gaps = [...name.matchAll(/ /g)].map((m) => m.index);
  if (!gaps.length) return [name];
  const middle = gaps.reduce((a, b) => (Math.abs(b - name.length / 2) < Math.abs(a - name.length / 2) ? b : a));
  return [name.slice(0, middle), name.slice(middle + 1)];
}
