import { BoxGeometry, CanvasTexture, Group, type MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import type { GardenPlant } from './brain';
import { matte, solid } from './plants3d';

const W = 0.6, H = 0.241, PX = 840;
const COLORS = { ok: '#4f9a1f', settling: '#2f86b8', dry: '#d9660a', hot: '#d9660a', offline: '#7b7466' };

/** Medinė lentelė su augalo pavadinimu ir drėgme, atremta į vazoną. */
export function createSign() {
  const group = new Group(), canvas = document.createElement('canvas');
  canvas.width = W * PX; canvas.height = H * PX;
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const wood = matte('#7d4c26');
  const face = matte('#fff', { map, roughness: 0.85, emissive: '#fff', emissiveMap: map, emissiveIntensity: 0.22 }) as MeshStandardMaterial;
  solid(group, new BoxGeometry(W + 0.03, H + 0.03, 0.022), wood, 0, H / 2 + 0.015);
  // Lapų šešėliai ant raidžių trukdytų skaityti.
  solid(group, new PlaneGeometry(W, H), face, 0, H / 2 + 0.015, 0.012).receiveShadow = false;
  group.rotation.x = -0.2;
  return {
    group,
    draw({ name, moisture, status }: GardenPlant) {
      const g = canvas.getContext('2d')!, w = canvas.width, h = canvas.height;
      g.fillStyle = '#fbeccb'; g.fillRect(0, 0, w, h);
      g.fillStyle = COLORS[status]; g.fillRect(0, h - 16, w, 16);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2b2414';
      // Ilgas pavadinimas pirmiausia mažinamas, tik tada trumpinamas.
      let size = 76, text = name;
      const wide = () => { g.font = `800 ${size}px Nunito, sans-serif`; return g.measureText(text).width > w - 28; };
      while (wide() && size > 50) size -= 2;
      if (wide()) { while (wide() && text.length > 1) text = text.slice(0, -1); text = `${text.trimEnd().slice(0, -1)}…`; }
      g.fillText(text, w / 2, 54);
      g.fillStyle = COLORS[status];
      g.font = '900 92px Nunito, sans-serif';
      g.fillText(moisture === null ? '–' : `${Math.round(moisture)} %`, w / 2, 134);
      map.needsUpdate = true;
    },
  };
}
