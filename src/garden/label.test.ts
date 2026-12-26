import { expect, it } from 'vitest';
import { split } from './label';

it('ilgą pavadinimą perskiria per vidurį, trumpą palieka', () => {
  const fits = (t: string) => t.length <= 10;
  expect(split('Augalas 1', fits)).toEqual(['Augalas 1']);
  expect(split('Hortenzija prie lango', fits)).toEqual(['Hortenzija', 'prie lango']);
  expect(split('Labaiilgaspavadinimas', fits)).toEqual(['Labaiilgaspavadinimas']);
});
