import { expect, it } from 'vitest';
import { sign, toSample, TuyaCloud } from './tuya';

const keys = { clientId: 'id', secret: 'slaptas' };
const NOW = 1_800_000_000_000;

function fake(answers: Record<string, unknown[]>) {
  const calls: { path: string; headers: Record<string, string> }[] = [];
  const request = (async (url: string, init: { headers: Record<string, string> }) => {
    const path = url.replace('https://openapi.tuyaeu.com', '');
    calls.push({ path, headers: init.headers });
    const list = answers[path.split('?')[0]];
    return Response.json(list.length > 1 ? list.shift() : list[0]);
  }) as unknown as typeof fetch;
  return { calls, cloud: new TuyaCloud(keys, undefined, request) };
}
const ok = (result: unknown) => ({ success: true, result });
const token = (access_token: string) => ok({ access_token, expire_time: 7200 });

it('pasirašo kiekvieną užklausą ir prisijungia tik kartą', async () => {
  const { calls, cloud } = fake({ '/v1.0/token': [token('A')], '/v2.0/cloud/thing/x/shadow/properties': [ok({ properties: [] })] });
  await cloud.properties('x');
  await cloud.properties('x');
  expect(calls.map((c) => c.path.split('?')[0])).toEqual(['/v1.0/token', '/v2.0/cloud/thing/x/shadow/properties', '/v2.0/cloud/thing/x/shadow/properties']);
  const { headers, path } = calls[1];
  expect(headers.access_token).toBe('A');
  expect(headers.sign).toBe(sign(keys, 'A', headers.t, path));
});

it('pasibaigus prisijungimui jungiasi iš naujo', async () => {
  const { calls, cloud } = fake({
    '/v1.0/token': [token('A'), token('B')],
    '/v2.0/cloud/thing/x/shadow/properties': [{ success: false, code: 1010, msg: 'token invalid' }, ok({ properties: [] })],
  });
  await cloud.properties('x');
  expect(calls.at(-1)!.headers.access_token).toBe('B');
});

it('kitas klaidas parodo, o ne nutyli', async () => {
  const { cloud } = fake({ '/v1.0/token': [{ success: false, code: 1004, msg: 'sign invalid' }] });
  await expect(cloud.devices()).rejects.toThrow('1004: sign invalid');
});

it('surenka visus įrenginių puslapius be vietinio rakto', async () => {
  const device = (id: string) => ({ id, name: id, category: 'zwjcy', online: true, local_key: 'paslaptis' });
  const { calls, cloud } = fake({
    '/v1.0/token': [token('A')],
    '/v1.0/iot-01/associated-users/devices': [ok({ devices: [device('a')], has_more: true, last_row_key: 'k1' }), ok({ devices: [device('b')], has_more: false })],
  });
  const devices = await cloud.devices();
  expect(devices.map((d) => d.id)).toEqual(['a', 'b']);
  expect(JSON.stringify(devices)).not.toContain('paslaptis');
  expect(calls.at(-1)!.path).toContain('?last_row_key=k1&size=50');
});

it('raktų nesiunčia į svetimą adresą', () => {
  expect(() => new TuyaCloud(keys, 'https://openapi.tuyaeu.com.example.com')).toThrow();
});

it('paverčia Tuya reikšmes matavimu su matavimo laiku', () => {
  const properties = [
    { code: 'humidity', value: 41, time: NOW },
    { code: 'temp_current', value: 235, time: NOW - 60_000 },
    { code: 'battery_percentage', value: 80, time: NOW },
  ];
  expect(toSample(properties, { temp_current: 1 })).toEqual({ reading: { at: NOW, moisture: 41, temperature: 23.5 }, battery: 80 });
});

it('be drėgmės arba jos laiko matavimo nėra', () => {
  const temperature = { code: 'temp_current', value: 20, time: NOW };
  expect(toSample([temperature], {}).reading).toBeNull();
  expect(toSample([temperature, { code: 'humidity', value: 40, time: 0 }], {}).reading).toBeNull();
});
