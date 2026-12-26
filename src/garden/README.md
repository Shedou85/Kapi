# Garden: Kapi šiltnamis

Kopijuoti visą aplanką į `src/garden`, tada `npm i three@0.187.0` ir `npm i -D @types/three@0.187`.

```tsx
<Garden
  plants={kapi.plants.map((p) => ({ id: p.id, name: p.name, photo: p.photo, moisture: p.reading?.moisture ?? null, status: p.status }))}
  night={night}
  onPlantTap={(id) => …}
  fallback={<img src="./img/kapi.webp" alt="" />}
/>
```

- Užpildo tėvinį elementą, todėl tėvui reikia aukščio.
- Paveikslėliai įdėti į paketą, tinklo nereikia. Taip veikia ir Electron `file://`.
- Kapi laisto tik kai `status` tampa `settling`, t. y. žmogui paspaudus „Jau palaisčiau“. To mygtuko čia nėra, jis lieka programoje.
- Rodoma iki 10 augalų: 5 apatinėje lentynoje, kiti lentyna aukščiau.
- `brain.ts` yra elgsena be piešimo, `actor.ts` – sąsaja, `kapi2d.ts` – dabartinė Kapi. 3D Kapi bus dar viena `Actor` realizacija, pakeičiama vienoje `Garden.tsx` eilutėje.
- Neišbandyta tikrame telefone, Raspberry Pi ir Electron lange.
