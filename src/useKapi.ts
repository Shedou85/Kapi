import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type AlertLog, analyseTrend, dueAlerts, HOUR, statusOf } from './domain/rules';
import type { Plant, Reading, Status } from './domain/types';
import { chime, notify } from './platform/notify';
import { load, save, store } from './platform/store';
import { SampleSource } from './sensors/sample';
import type { SensorInfo } from './sensors/source';
import { alertText } from './ui/text';

export interface Settings { notifications: boolean; sound: boolean; night: boolean }
export interface PlantView extends Plant {
  reading: Reading | null;
  status: Status;
  hoursToDry: number | null;
  lastWatering: number | null;
  sensor: SensorInfo | undefined;
}
export type PlantDraft = Pick<Plant, 'name' | 'place' | 'sensorId' | 'photo'>;

// Kai atsiras tikri jutikliai, čia pakeičiamas tik šaltinis.
const sample = new SampleSource(store);
export const source = sample as import('./sensors/source').SensorSource;

const newPlant = (id: string, draft: PlantDraft, minMoisture = 30): Plant => ({ id, ...draft, minMoisture, maxTemperature: 28, wateredAt: null });
const START_PLANTS = () => [
  newPlant('1', { name: 'Augalas 1', place: 'Svetainė, ant palangės', sensorId: 'demo-1' }, 35),
  newPlant('2', { name: 'Augalas 2', place: 'Virtuvė, prie lango', sensorId: 'demo-2' }),
];
const START_SETTINGS: Settings = { notifications: false, sound: true, night: true };

export function useKapi() {
  const [plants, setPlants] = useState<Plant[]>(() => load('kapi.plants', START_PLANTS()));
  const [settings, setSettings] = useState<Settings>(() => load('kapi.settings', START_SETTINGS));
  const [sensors, setSensors] = useState<SensorInfo[]>([]);
  const [readings, setReadings] = useState<Record<string, Reading | null>>({});
  const [histories, setHistories] = useState<Record<string, Reading[]>>({});
  const [now, setNow] = useState(Date.now);
  const [loaded, setLoaded] = useState(false);
  const alerts = useRef<AlertLog>(load('kapi.alerts', {}));

  useEffect(() => save('kapi.plants', plants), [plants]);
  useEffect(() => save('kapi.settings', settings), [settings]);

  const refresh = useCallback(async () => {
    const entries = await Promise.all(plants.map(async (p) => [p.sensorId, await source.latest(p.sensorId).catch(() => null)] as const));
    setReadings(Object.fromEntries(entries));
    setNow(Date.now());
    setLoaded(true);
  }, [plants]);

  const refreshHistory = useCallback(async () => {
    const to = Date.now();
    const entries = await Promise.all(plants.map(async (p) => [p.sensorId, await source.history(p.sensorId, to - 14 * 24 * HOUR, to, HOUR).catch(() => [])] as const));
    setHistories(Object.fromEntries(entries));
    setSensors(await source.sensors().catch(() => []));
  }, [plants]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(refresh, 1000);
    return () => clearInterval(timer);
  }, [refresh]);
  useEffect(() => {
    void refreshHistory();
    const timer = setInterval(refreshHistory, 60_000);
    return () => clearInterval(timer);
  }, [refreshHistory]);

  const views = useMemo<PlantView[]>(() => plants.map((p) => {
    const reading = readings[p.sensorId] ?? null;
    const status = statusOf(p, reading, now);
    const history = histories[p.sensorId] ?? [];
    const trend = analyseTrend(reading ? [...history, reading] : history, p.minMoisture);
    return {
      ...p, reading, status,
      hoursToDry: status === 'settling' ? null : trend.hoursToDry,
      lastWatering: Math.max(p.wateredAt ?? 0, trend.lastWatering ?? 0) || null,
      sensor: sensors.find((s) => s.id === p.sensorId),
    };
  }), [plants, readings, histories, sensors, now]);

  useEffect(() => {
    if (!loaded) return;
    const { fire, log } = dueAlerts(Object.fromEntries(views.map((v) => [v.id, v.status])), alerts.current, now);
    alerts.current = log;
    save('kapi.alerts', log);
    for (const { id, status } of fire) {
      const plant = views.find((v) => v.id === id)!;
      if (settings.notifications) void notify(plant.name, alertText(plant, status, plant.reading));
    }
    if (fire.length && settings.sound) chime();
  }, [views, loaded, now, settings]);

  const change = (id: string, patch: Partial<Plant>) => setPlants((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  return {
    plants: views, settings, sensors, now, loaded,
    freeSensors: sensors.filter((s) => !plants.some((p) => p.sensorId === s.id)),
    change,
    setSettings: (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })),
    watered(id: string) {
      const plant = plants.find((p) => p.id === id);
      if (plant) sample.water(plant.sensorId);
      change(id, { wateredAt: Date.now() });
    },
    add(draft: PlantDraft) {
      const id = crypto.randomUUID?.() ?? String(Date.now());
      setPlants((list) => [...list, newPlant(id, draft)]);
      return id;
    },
    remove: (id: string) => setPlants((list) => list.filter((p) => p.id !== id)),
    demoDry() {
      const plant = views.find((p) => p.status === 'ok') ?? views[0];
      if (!plant) return;
      sample.dryOut(plant.sensorId, Math.max(5, plant.minMoisture - 8));
      change(plant.id, { wateredAt: null });
    },
    demoReset() {
      sample.reset();
      alerts.current = {};
      setPlants(START_PLANTS());
    },
  };
}
export type Kapi = ReturnType<typeof useKapi>;
