import {
  BufferAttribute, type BufferGeometry, DataTexture, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial,
  type Object3D, RepeatWrapping, RGBAFormat, Vector2, Vector3,
} from 'three';
import { matte } from './plants3d';

const LAYERS = 18;
const SIZE = 256, CELLS = 26;

/** Išklotas plaukelių raštas: R – aukštis, G – atspalvis, B – kuokštai. Kraštai sutampa. */
function strands() {
  const spread = Array.from({ length: CELLS * CELLS }, () => [Math.random(), Math.random(), Math.random(), Math.random()]);
  const tufts = Array.from({ length: 64 }, () => Math.random());
  const data = new Uint8Array(SIZE * SIZE * 4), at = (n: number, m: number) => ((n % m) + m) % m;
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const u = x / SIZE * CELLS, v = y / SIZE * CELLS, cx = Math.floor(u), cy = Math.floor(v);
    let height = 0, tint = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const [ox, oy, length, shade] = spread[at(cy + j, CELLS) * CELLS + at(cx + i, CELLS)];
      const d = Math.hypot(cx + i + ox - u, cy + j + oy - v), h = (0.5 + 0.5 * length) * (1 - (d / 0.78) ** 1.4);
      if (h > height) { height = h; tint = shade; }
    }
    const a = x / SIZE * 8, b = y / SIZE * 8, ax = Math.floor(a), by = Math.floor(b), s = smooth(a - ax), t = smooth(b - by);
    const tuft = (i: number, j: number) => tufts[at(by + j, 8) * 8 + at(ax + i, 8)];
    const clump = (tuft(0, 0) * (1 - s) + tuft(1, 0) * s) * (1 - t) + (tuft(0, 1) * (1 - s) + tuft(1, 1) * s) * t;
    data.set([height * 255, tint * 255, clump * 255, 255], (y * SIZE + x) * 4);
  }
  const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

interface FurOptions {
  /** Plaukelių ilgis. */
  length?: number;
  color?: string;
  /** Ar spalva nurodyta kiekvienam taškui atskirai. */
  painted?: boolean;
  /** Kiek kartų raštas telpa aplink ir aukštyn. */
  repeat?: [number, number];
  /** Kryptis, kuria plaukeliai sušukuoti. */
  comb?: [number, number, number];
}

/** Kailis: tas pats paviršius keliais sluoksniais, kuriuose plaukeliai vis plonesni. */
export function createFur() {
  const map = strands(), shapes: InstancedBufferGeometry[] = [];
  return {
    cover(parent: Object3D, base: BufferGeometry, { length = 0.03, color = '#fff', painted = false, repeat = [4, 3], comb = [0, -0.8, -0.5] }: FurOptions = {}) {
      const shape = new InstancedBufferGeometry();
      shape.index = base.index;
      for (const [name, attribute] of Object.entries(base.attributes)) shape.setAttribute(name, attribute);
      if (!base.attributes.fluff) shape.setAttribute('fluff', new BufferAttribute(new Float32Array(base.attributes.position.count).fill(1), 1));
      shape.setAttribute('layer', new InstancedBufferAttribute(Float32Array.from({ length: LAYERS }, (_, i) => i / (LAYERS - 1)), 1));
      shape.instanceCount = LAYERS;
      const material = matte(color, { vertexColors: painted, roughness: 1 });
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { uStrands: { value: map }, uLength: { value: length }, uComb: { value: new Vector3(...comb) }, uRepeat: { value: new Vector2(...repeat) } });
        shader.vertexShader = `attribute float layer, fluff;
uniform float uLength;
uniform vec3 uComb;
uniform vec2 uRepeat;
varying float vLayer, vFluff;
varying vec2 vStrand;
${shader.vertexShader.replace('#include <begin_vertex>', `
vec3 lying = uComb - normal * dot(uComb, normal);
vec3 transformed = position + (normal * layer * .75 + lying * layer * layer) * uLength * fluff;
vLayer = layer;
vFluff = fluff;
vStrand = uv * uRepeat;`)}`;
        shader.fragmentShader = `uniform sampler2D uStrands;
varying float vLayer, vFluff;
varying vec2 vStrand;
${shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
vec4 strand = texture2D(uStrands, vStrand);
if (vLayer > 0. && (vFluff < .03 || strand.r * (.72 + .5 * strand.b) < vLayer)) discard;
float depth = mix(.95, mix(.5, 1.3, vLayer), smoothstep(.0, .35, vFluff));
float hairy = mix(.08, 1., smoothstep(.0, .35, vFluff));
diffuseColor.rgb *= depth * mix(1., (.84 + .3 * strand.g) * (.86 + .28 * strand.b), hairy);`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
// Kontūre plaukeliai persišviečia.
float edge = 1. - abs(dot(normal, normalize(vViewPosition)));
reflectedLight.directDiffuse += diffuseColor.rgb * edge * edge * edge * .55 * smoothstep(.0, .3, vFluff) * reflectedLight.indirectDiffuse * 3.;`)}`;
      };
      const mesh = new Mesh(shape, material);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      parent.add(mesh);
      shapes.push(shape);
      // Šešėlį meta tik pats kūnas, be plaukelių.
      const caster = new Mesh(base, new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
      caster.castShadow = true;
      parent.add(caster);
    },
    /** Mažiau sluoksnių lėtam įrenginiui. */
    thin() {
      if (shapes[0].instanceCount <= 8) return false;
      const count = Math.max(8, shapes[0].instanceCount - 5);
      for (const s of shapes) {
        // Likę sluoksniai paskirstomi iš naujo, kad kailis nesutrumpėtų.
        const layer = s.attributes.layer as InstancedBufferAttribute;
        for (let i = 0; i < count; i++) layer.setX(i, i / (count - 1));
        layer.needsUpdate = true;
        s.instanceCount = count;
      }
      return true;
    },
  };
}
