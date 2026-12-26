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

## Kur kas yra

- `src/domain` – laistymo taisyklės, prognozė ir įspėjimai, be jokios sąsajos.
- `src/sensors/source.ts` – jutiklių sąsaja. Tikri jutikliai prijungiami parašius naują jos versiją vietoj `sample.ts`.
- `src/useKapi.ts` – programos būsena.
- `src/ui` – langai.
- `electron` – Windows ir Mac apvalkalas, `android` – Android apvalkalas (Capacitor).

Augalai, ribos ir nustatymai saugomi tik įrenginyje.
