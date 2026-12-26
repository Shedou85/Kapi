import { DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Texture, type Vector3 } from 'three';
import type { Actor } from './actor';

// Paveikslėlio taškai (480 × 550), kuriuose yra kaklas, rankos ir snapelis.
const W = 480, H = 550, HEIGHT = 1.52, WIDTH = HEIGHT * W / H;
const HANDS = [318, 360], SPOUT = [450, 362], LIFT = 115;
const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const VERTEX = /* glsl */ `
uniform float uHead, uCan, uPhase, uWalk, uBreath, uBraid;
vec2 turn(vec2 p, vec2 o, float a) { p -= o; return o + vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a)); }
`;
const WARP = /* glsl */ `
vec3 transformed = position;
vec2 p = vec2(uv.x * ${W}., (1. - uv.y) * ${H}.), q = p;
// rankos su laistytuvu
float top = mix(290., 248., smoothstep(292., 332., p.x));
float can = smoothstep(236., 276., p.x) * smoothstep(top, top + 38., p.y) * (1. - smoothstep(474., 500., p.y));
q = mix(q, turn(q, vec2(${HANDS}.), uCan), can);
q.y -= can * uCan * ${LIFT}.;
// galva ir kasa
float braid = smoothstep(128., 96., p.x) * (1. - smoothstep(372., 392., p.y));
q = mix(q, turn(q, vec2(215., 285.), uHead), max(smoothstep(300., 245., p.y), braid));
q.x += uBraid * braid * smoothstep(190., 370., p.y) * 16.;
q.y -= uBreath * 5. * smoothstep(520., 250., p.y);
// kojos žengia pakaitomis
float leg = smoothstep(484., 520., p.y), phase = uPhase + 3.14159 * smoothstep(200., 222., p.x);
q.x += leg * uWalk * 13. * sin(phase);
q.y -= leg * uWalk * 13. * max(0., cos(phase));
transformed.xy = vec2(q.x / ${W}. - .5, 1. - q.y / ${H}.) * vec2(${WIDTH.toFixed(4)}, ${HEIGHT.toFixed(4)});
`;

/** Kapi iš paveikslėlio: viena plokštuma, kurią lanksto vaizdo plokštė, ir dvi veido išraiškos. */
export function createKapi2D(laughing: Texture, looking: Texture): Actor {
  const u = { uHead: { value: 0 }, uCan: { value: 0 }, uPhase: { value: 0 }, uWalk: { value: 0 }, uBreath: { value: 0 }, uBraid: { value: 0 }, uEye: { value: 1 }, uMouth: { value: 0 }, uLooking: { value: looking } };
  const material = new MeshBasicMaterial({ map: laughing, transparent: true, toneMapped: false, side: DoubleSide, fog: false });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = VERTEX + shader.vertexShader.replace('#include <begin_vertex>', WARP);
    shader.fragmentShader = 'uniform sampler2D uLooking;\nuniform float uEye, uMouth;\n' + shader.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      float line = (1. - vMapUv.y) * ${H}.;
      diffuseColor *= mix(texture2D(map, vMapUv), texture2D(uLooking, vMapUv), line < 169. ? uEye : 1. - uMouth);`);
  };
  const geometry = new PlaneGeometry(WIDTH, HEIGHT, 48, 55);
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  const object = new Group();
  object.add(mesh);

  let side = 1, flip = 1, blink = 2;
  return {
    object, height: HEIGHT,
    update(p, time, dt, light) {
      const s = Math.sin(p.phase), breath = Math.sin(time * 2.3);
      if (Math.abs(Math.sin(p.yaw)) > 0.3) side = Math.sign(Math.sin(p.yaw));
      flip = dt ? flip + (side - flip) * (1 - Math.exp(-11 * dt)) : side;
      const across = Math.abs(flip) < 0.06 ? 0.06 * (Math.sign(flip) || 1) : flip;
      object.position.set(p.x, Math.abs(Math.cos(p.phase)) * 0.035 * p.walk + p.jump - 0.032, p.z);
      object.rotation.z = -flip * (p.lean * 0.25 + p.pour * 0.1 + p.walk * 0.04) + s * 0.045 * p.walk;
      object.scale.set(across, (1 + breath * 0.004 - p.jump * 0.1) * (1 - p.sit * 0.06), 1);
      object.updateMatrixWorld();
      material.color.setScalar(0.55 + 0.45 * light);

      blink -= dt;
      if (blink < -0.12) blink = 1.6 + Math.random() * 3.4;
      u.uEye.value = 1 - step(0.35, 0.65, Math.max(p.happy, p.sleep, blink < 0 ? 1 : 0));
      u.uMouth.value = step(0.22, 0.42, p.mouth) * (1 - p.sleep);
      u.uHead.value = -(p.nod * 0.5 + p.pour * 0.05) + p.tiltHead * 0.55 + breath * 0.012 + s * 0.035 * p.walk - p.sit * 0.05 + p.worried * 0.05;
      u.uCan.value = p.pour * 0.32;
      u.uPhase.value = p.phase;
      u.uWalk.value = p.walk;
      u.uBreath.value = breath;
      u.uBraid.value = Math.sin(time * 1.7) * 0.35 + s * 0.8 * p.walk;
    },
    spout(out: Vector3) {
      const a = u.uCan.value, x = SPOUT[0] - HANDS[0], y = SPOUT[1] - HANDS[1];
      out.set(((HANDS[0] + x * Math.cos(a) - y * Math.sin(a)) / W - 0.5) * WIDTH, (1 - (HANDS[1] + x * Math.sin(a) + y * Math.cos(a) - LIFT * a) / H) * HEIGHT, 0);
      return object.localToWorld(out);
    },
    dispose() { geometry.dispose(); material.dispose(); },
  };
}
