/** Patikrina ryšį su Tuya debesimi ir parodo, ką praneša jutikliai: `npm run jutikliai`. */
import { toSample, TuyaCloud } from './tuya.ts';

const { TUYA_CLIENT_ID: clientId, TUYA_SECRET: secret, TUYA_HOST: host } = process.env;

async function main() {
  if (!clientId || !secret) throw new Error('Faile .env trūksta TUYA_CLIENT_ID arba TUYA_SECRET.');
  const cloud = new TuyaCloud({ clientId, secret }, host || undefined);
  const devices = await cloud.devices();
  if (!devices.length) console.log('Įrenginių nerasta. Patikrink, ar Smart Life paskyra susieta ir ar parinktas tinkamas duomenų centras.');
  for (const device of devices) {
    console.log(`\n${device.name} (${device.category}, ${device.online ? 'prisijungęs' : 'neprisijungęs'})`);
    try {
      const properties = await cloud.properties(device.id);
      const scales = await cloud.scales(device.id);
      for (const p of properties) console.log(`  ${p.code} = ${JSON.stringify(p.value)}, skalė ${scales[p.code] ?? '?'}, ${p.time ? new Date(p.time).toLocaleString('lt-LT') : 'laikas nežinomas'}`);
      console.log('  Kapi matytų:', JSON.stringify(toSample(properties, scales)));
    } catch (error) {
      console.log('  Nepavyko perskaityti:', (error as Error).message);
    }
  }
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
