# Rumsläsaren (Måla väggen och Mitt rum)

Hittar vägg, golv, bord, soffa, säng och fönster i ett foto. Allt räknas ut i kundens egen webbläsare, och inget foto skickas.

| Fil | Vad |
|---|---|
| `assets/syn/syn.js` | Läsaren, en egen tråd. Byggs av `lasare.js` (se nedan). |
| `assets/syn/syn.bin`, `syn.json` | Modellen, 2,4 MB. Hämtas först när någon lägger in ett eget foto. |
| `assets/syn/syn.wasm`, `syn-simd.wasm` | Räknemotorn från TensorFlow.js. |
| `assets/syn/vagg.js` | Väggens kant, en egen tråd. `tools/build.py` skapar den av `assets/js/vagg.js`. |
| `assets/syn/vagg-<rum>.webp` | Exempelrummens väggar, kontrollerade för hand. Görs med `masker.py` och `masker.json`. |
| `assets/syn/golv-<rum>.webp` | Exempelrummens golv: var det syns och hur mörkt det ligger. Mattorna i Mitt rum klipps av det, så att soffan och bordsbenen står ovanpå. Görs med `golv.py` och `golv.json`; titta på provbilderna efteråt. |
| `assets/js/syn.js` | Det sidorna använder: `RQ.syn.read`, `karta`, `readWall`, `vagg`, `fin`, `mala` och `golvbild` (golvet i kundens eget foto, räknas ut första gången en matta läggs in). |

## Bygga om läsaren (behövs sällan)

    npm i @tensorflow/tfjs-core@4.22 @tensorflow/tfjs-backend-wasm@4.22
    npx esbuild tools/syn/lasare.js --bundle --minify --format=iife --target=safari15 --outfile=assets/syn/syn.js

`modell.py` gör om den ursprungliga modellen (`deeplabv3_mnv2_ade20k_train_2018_12_03`) till `syn.bin` och `syn.json`.

## Licenser

Modellen (DeepLab v3+ med MobileNet v2) och TensorFlow.js kommer från Google och har licensen Apache 2.0, se
`assets/syn/LICENSE.txt`. Modellen är tränad på bildsamlingen ADE20K. Ta med det i den juridiska genomgången före lansering.
