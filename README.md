# Kapi

Programa stebi augalų dirvos drėgmę ir temperatūrą ir pasako, kada laikas palaistyti. Viena programa veikia Windows, Mac ir Android įrenginiuose.

Kol kas duomenys pavyzdiniai, tikri jutikliai neprijungti.

## Paleidimas

Reikia Node.js 24 arba naujesnės versijos.

```
npm install
npm run dev        # naršyklėje
npm run desktop    # kompiuterio programa
npm test
```

Programų rinkimas: GitHub skiltyje **Actions → Kapi → Run workflow**. Vietoje: `npm run dist:win`, `npm run dist:mac` (tik Mac kompiuteryje), o Android: `npm run android:sync` ir `./gradlew assembleDebug` aplanke `android` (reikia Android SDK).

## Tuya ryšio patikrinimas

Aplanke sukurk failą `.env` su dviem eilutėmis ir paleisk `npm run jutikliai`. Šio failo niekam nesiųsk ir į GitHub nekelk.

```
TUYA_CLIENT_ID=...
TUYA_SECRET=...
```

Jei paskyra ne Vidurio Europos duomenų centre, pridėk `TUYA_HOST=https://...`.

## Kur kas yra

- `src/domain` – laistymo taisyklės, prognozė ir įspėjimai, be jokios sąsajos.
- `src/sensors/source.ts` – jutiklių sąsaja. Tikri jutikliai prijungiami parašius naują jos versiją vietoj `sample.ts`.
- `server` – tikrų jutiklių skaitymas per Tuya debesį. Kol kas tik ryšio patikrinimas, prie programos neprijungta.
- `src/useKapi.ts` – programos būsena.
- `src/ui` – langai.
- `electron` – Windows ir Mac apvalkalas, `android` – Android apvalkalas (Capacitor).

Augalai, ribos ir nustatymai saugomi tik įrenginyje.
