import type { Reading } from '../domain/types';

export interface SensorInfo {
  id: string;
  label: string;
  /** Baterijos likutis procentais, jei jutiklis jį praneša. */
  battery?: number;
}

/**
 * Vienintelė vieta, per kurią programa mato jutiklius. Tikriems jutikliams
 * (ESP32, Bluetooth, Zigbee ar kt.) reikia tik naujos šios sąsajos versijos.
 *
 * Matavimai gali ateiti kas kelias minutes arba visai nutrūkti, todėl
 * `Reading.at` turi būti matavimo, o ne gavimo laikas.
 * Paskyrų raktai laikomi tik serveryje, niekada programoje.
 */
export interface SensorSource {
  sensors(): Promise<SensorInfo[]>;
  /** Paskutinis žinomas matavimas, kad ir koks senas. */
  latest(sensorId: string): Promise<Reading | null>;
  /** Matavimai nuo `from` iki `to`, seniausias pirmas, kas `step` ms. */
  history(sensorId: string, from: number, to: number, step: number): Promise<Reading[]>;
}
