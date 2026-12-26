import { createHash, createHmac } from 'node:crypto';
import type { Reading } from '../src/domain/types.ts';

export interface TuyaKeys { clientId: string; secret: string }
export interface Device { id: string; name: string; category: string; online: boolean }
export interface Property { code: string; value: unknown; time: number }
export interface Sample { reading: Reading | null; battery?: number }

/** Lietuvos paskyroms paprastai tinka Vidurio Europos duomenų centras. */
const EUROPE = 'https://openapi.tuyaeu.com';
const HOST = /^https:\/\/openapi[a-z-]*\.(tuya(eu|us|cn|in)|iotbing)\.com$/;
const MOISTURE = ['humidity', 'soil_moisture', 'humidity_current', 'humidity_value', 'va_humidity'];
const TEMPERATURE = ['temp_current', 'va_temperature', 'temperature'];
const BATTERY = ['battery_percentage', 'va_battery'];
const EXPIRED = [1010, 1011];

export class TuyaError extends Error {
  readonly code: number;
  constructor(code: number, message: string) {
    super(`Tuya klaida ${code}: ${message}`);
    this.code = code;
  }
}

/** `path` užklausos parametrai turi būti surikiuoti pagal abėcėlę. */
export function sign(keys: TuyaKeys, token: string, t: string, path: string): string {
  const emptyBody = createHash('sha256').update('').digest('hex');
  return createHmac('sha256', keys.secret)
    .update(`${keys.clientId}${token}${t}GET\n${emptyBody}\n\n${path}`)
    .digest('hex').toUpperCase();
}

/** Tik skaito: jokių komandų įrenginiams nesiunčia. */
export class TuyaCloud {
  private token = '';
  private expires = 0;
  private keys: TuyaKeys;
  private host: string;
  private request: typeof fetch;

  constructor(keys: TuyaKeys, host = EUROPE, request: typeof fetch = fetch) {
    if (!HOST.test(host)) throw new Error(`Netinkamas Tuya adresas: ${host}`);
    this.keys = keys;
    this.host = host;
    this.request = request;
  }

  async devices(): Promise<Device[]> {
    const found: Device[] = [];
    let last = '';
    for (;;) {
      const page = await this.get(`/v1.0/iot-01/associated-users/devices?${last && `last_row_key=${encodeURIComponent(last)}&`}size=50`);
      for (const { id, name, category, online } of page.devices ?? []) found.push({ id, name, category, online });
      if (!page.has_more || !page.last_row_key || page.last_row_key === last) return found;
      last = page.last_row_key;
    }
  }

  async properties(id: string): Promise<Property[]> {
    const result = await this.get(`/v2.0/cloud/thing/${encodeURIComponent(id)}/shadow/properties`);
    return result.properties ?? [];
  }

  /** Kiek skaitmenų po kablelio turi kiekviena reikšmė, pvz., 235 ir 1 reiškia 23,5. */
  async scales(id: string): Promise<Record<string, number>> {
    const result = await this.get(`/v1.0/iot-03/devices/${encodeURIComponent(id)}/specification`);
    return Object.fromEntries((result.status ?? []).map((s: { code: string; values: string }) => [s.code, JSON.parse(s.values || '{}').scale ?? 0]));
  }

  private async get(path: string): Promise<any> {
    if (Date.now() >= this.expires) await this.login();
    try {
      return await this.send(path, this.token);
    } catch (error) {
      if (!(error instanceof TuyaError) || !EXPIRED.includes(error.code)) throw error;
      await this.login();
      return this.send(path, this.token);
    }
  }

  private async login() {
    const result = await this.send('/v1.0/token?grant_type=1', '');
    this.token = result.access_token;
    this.expires = Date.now() + (result.expire_time - 60) * 1000;
  }

  private async send(path: string, token: string): Promise<any> {
    const t = String(Date.now());
    const headers: Record<string, string> = { client_id: this.keys.clientId, sign: sign(this.keys, token, t, path), t, sign_method: 'HMAC-SHA256' };
    if (token) headers.access_token = token;
    const response = await this.request(this.host + path, { headers, signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`Tuya neatsako (HTTP ${response.status})`);
    const body = await response.json();
    if (!body.success) throw new TuyaError(body.code, body.msg);
    return body.result;
  }
}

export function toSample(properties: Property[], scales: Record<string, number>): Sample {
  const pick = (codes: string[]) => {
    const p = codes.map((c) => properties.find((x) => x.code === c)).find((x) => typeof x?.value === 'number');
    return p && { value: (p.value as number) / 10 ** (scales[p.code] ?? 0), at: p.time };
  };
  const moisture = pick(MOISTURE);
  const temperature = pick(TEMPERATURE);
  const complete = moisture && temperature && moisture.at > 0;
  return {
    // Laikas imamas iš drėgmės: pagal ją sprendžiama, ar laikas laistyti.
    reading: complete ? { at: moisture.at, moisture: moisture.value, temperature: temperature.value } : null,
    battery: pick(BATTERY)?.value,
  };
}
