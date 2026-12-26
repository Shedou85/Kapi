export interface Reading {
  at: number;
  /** Dirvos drėgmė, procentais. */
  moisture: number;
  /** Temperatūra, °C. */
  temperature: number;
}

export interface Plant {
  id: string;
  name: string;
  place: string;
  sensorId: string;
  /** Sumažinta nuotrauka (data: adresas). */
  photo?: string;
  minMoisture: number;
  maxTemperature: number;
  /** Kada žmogus paspaudė „Jau palaisčiau“. */
  wateredAt: number | null;
}

export type Status = 'ok' | 'dry' | 'settling' | 'hot' | 'offline';
