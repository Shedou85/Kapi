# Garden: Kapi šiltnamis (3D)

Kopijuoti visą aplanką į `src/garden`, tada `npm i three@0.187.0` ir `npm i -D @types/three@0.187`.

```tsx
<Garden
  plants={kapi.plants.map((p) => ({ id: p.id, name: p.name, photo: p.photo, moisture: p.reading?.moisture ?? null, status: p.status }))}
  night={night}
  onPlantTap={(id) => …}
  fallback={<img src="./img/kapi.webp" alt="" />}
/>
```

- Užpildo tėvinį elementą, todėl tėvui reikia aukščio. Tinklo nereikia.
- Pavadinimas ir drėgmė užrašyti ant vazono, todėl Kapi praeina prieš juos ir niekas neuždengia augalo. Raidėms reikia Nunito 800 ir 900.
- Virš kiekvieno augalo yra permatomas mygtukas: paryškina užvedus pelytę, palietus ir pasirinkus klaviatūra.
- Kapi laisto tik kai `status` tampa `settling`. Mygtuko „Jau palaisčiau“ čia nėra, jis lieka programoje.
- `ref.perform('sweep' | 'wipe' | 'greet' | 'nap')` paprašo konkretaus darbo. Nebūtina: ramiu metu ji dirba pati.
- Iki 10 augalų: 5 apatinėje lentynoje, kiti lentyna aukščiau.
- `brain.ts` yra elgsena be piešimo, `kapi3d.ts` – Kapi išvaizda ir judesys, `fur.ts` – kailis, `fabrics.ts` – audiniai, kasa ir skarda, `room.ts` – kambarys, `label.ts` – vazonų etiketės.
- Lėtame įrenginyje pats sumažina raišką ir kailio sluoksnius.
- Neišbandyta tikrame telefone ir Raspberry Pi.
