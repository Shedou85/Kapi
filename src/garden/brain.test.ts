import { describe, expect, it } from 'vitest';
import type { Status } from '../domain/types';
import { Brain, type GardenPlant } from './brain';

const spots = new Map([['a', { x: -1.4, y: 0.14, z: -0.4 }], ['b', { x: 1.4, y: 0.14, z: -0.4 }]]);
const plants = (a: Status, b: Status): GardenPlant[] => [
  { id: 'a', name: 'Fikusas', moisture: 60, status: a },
  { id: 'b', name: 'Hortenzija', moisture: 19, status: b },
];
/** Leidžia laiką po 1/30 s ir grąžina viską, ką Kapi pasakė. */
function run(brain: Brain, seconds: number, each?: () => void) {
  const said = new Set<string>();
  for (let i = 0; i < seconds * 30; i++) { brain.update(1 / 30); if (brain.speech) said.add(brain.speech); each?.(); }
  return [...said].join(' | ');
}

describe('Kapi elgsena', () => {
  it('pirmiausia nueina prie sauso augalo ir paprašo palaistyti', () => {
    const brain = new Brain();
    brain.setPlants(plants('ok', 'dry'), spots);
    expect(run(brain, 7)).toContain('Hortenzija: dirva per sausa');
    expect(brain.body.x).toBeCloseTo(1.4 - 0.7, 1);
  });
  it('laisto tik žmogui patvirtinus', () => {
    const brain = new Brain();
    brain.setPlants(plants('ok', 'dry'), spots);
    const poured = new Set<string | null>();
    run(brain, 60, () => poured.add(brain.pouringOn));
    expect([...poured]).toEqual([null]);
    brain.setPlants(plants('ok', 'settling'), spots);
    run(brain, 20, () => poured.add(brain.pouringOn));
    expect(poured.has('b')).toBe(true);
    brain.setPlants(plants('ok', 'ok'), spots);
    expect(run(brain, 4)).toContain('Hortenzija atsigavo');
    expect(brain.pouringOn).toBeNull();
  });
  it('praneša apie karštį ir tylintį jutiklį', () => {
    const brain = new Brain();
    brain.setPlants(plants('hot', 'offline'), spots);
    const said = run(brain, 90);
    expect(said).toContain('Fikusas: čia per karšta');
    expect(said).toContain('Hortenzija: negirdžiu jutiklio');
  });
  it('paspaudus augalą tuoj eina prie jo', () => {
    const brain = new Brain();
    brain.setPlants(plants('ok', 'dry'), spots);
    run(brain, 4);
    brain.visit('a');
    expect(run(brain, 11)).toContain('Fikusas: drėgmė 60 %');
    expect(brain.body.x).toBeLessThan(0);
  });
  it('nesutrinka, kai augalas pašalinamas jai einant', () => {
    const brain = new Brain();
    brain.setPlants(plants('ok', 'dry'), spots);
    run(brain, 1);
    brain.setPlants([], new Map());
    expect(run(brain, 90)).toContain('Pridėk pirmą augalą');
  });
  it('naktį snaudžia, bet apie sausą augalą vis tiek primena', () => {
    const brain = new Brain();
    brain.night = true;
    brain.setPlants(plants('ok', 'dry'), spots);
    let slept = 0;
    expect(run(brain, 80, () => { slept = Math.max(slept, brain.goal.sleep); })).toContain('per sausa');
    expect(slept).toBeGreaterThan(0.9);
  });
  it('be judesių iškart stovi prie svarbiausio augalo', () => {
    const brain = new Brain(true);
    brain.setPlants(plants('ok', 'dry'), spots);
    expect(brain.body.x).toBeCloseTo(0.68);
    expect(brain.speech).toContain('Hortenzija');
  });
  it('nutraukta šlavimą padeda šluotą, o laistytuvą nešasi tik laistydama', () => {
    const brain = new Brain();
    brain.setPlants(plants('ok', 'ok'), spots);
    brain.perform('sweep');
    const tools = new Set<string | null>();
    run(brain, 6, () => tools.add(brain.held));
    expect(tools.has('broom')).toBe(true);
    brain.visit('a');
    expect(brain.held).toBeNull();
    brain.setPlants(plants('ok', 'settling'), spots);
    run(brain, 20, () => tools.add(brain.held));
    expect(tools.has('can')).toBe(true);
    expect(brain.held).not.toBe('can');
  });
});
