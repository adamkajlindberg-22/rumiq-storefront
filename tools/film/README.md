# Nya filmen på startsidan (21–22 dec)

Skripten bygger sex steg per format ur färdiga 4K-bilder, så att soffan har samma pixlar i alla steg.
Bilderna finns i Higgsfield (jobb-id nedan). Hämta dem till samma mapp som skripten med namnen här.

| Fil | Vad | Jobb-id |
|---|---|---|
| A2 | dator, färdigt rum, dag | 6cdf6d15-64cb-49d7-9b2e-ec4291af5e52 |
| K0 | dator, tomt rum | 989a45e3-b627-4d50-8333-44a6e5871b43 |
| KV2 | dator, kväll | 2fb327d2-ea04-4d7e-b64b-6b6029f9e332 |
| A3 | dator, korgen till höger | 3fc81f46-6f58-4d10-8635-296b420d996f |
| KV3 | dator, kväll med korgen till höger | a8b93f35-d729-4f53-9c65-28426e49686d |
| P2 | telefon, färdigt rum, dag | f83c0fe8-2046-46a9-9c1c-d745a77368c8 |
| PK0 | telefon, tomt rum | 540cdc21-ebbb-45cc-b339-7412c263be1b |
| PM | telefon, utan korg, lampa och vas | 016514d7-9ade-4791-97cc-c1b15affb650 |
| PKV | telefon, kväll | 9356dbfe-a64b-4b50-90a0-a8586b167c3a |
| P4 | telefon, korgen vid bordet | 27eadda3-17ee-45b8-ae57-e51c2b66ee2e |
| PKV3 | telefon, kväll med korgen vid bordet | 1b7b2aaa-1fbc-4b30-9d77-e3f028f80b30 |

Ordning: `tavlor.py`, `korg_d.py`, `korg_m.py`, `steg_dator.py` (D1–D6), `steg_telefon.py` (M1–M6).

## Steg 2: rörelserna (22 dec, 60 krediter)

Åtta klipp från Kling 4.5 Preview (3 s, 1080p, precision, start- och slutbild ur serien, 7,5 krediter styck). MiniMax H3 svarade
med fel den dagen (krediterna kom tillbaka direkt).

| Steg | Dator | Telefon |
|---|---|---|
| 1 gardinen | c2aac4d4-3a72-405f-be36-b125ef2215c8 | 2336dd54-ac4d-49a1-b78b-c412b46140a2 |
| 2 mattan | f8e1e4bc-5614-43f1-98db-421796bd2135 | 887f236e-f1e0-4aff-af27-c1d189be9bac |
| 3 lampan och vasen | ef8e6dd3-7cd3-4478-b8af-9631e1fcae56 | 24b157b0-8405-4ed9-b3e4-2c7b981d964d |
| 4 pläd, kuddar, korg | f3cec9e6-67e8-404f-bbe4-3bd8e89f6ebf | 0b474384-3ed4-41a8-a7e8-14e550c20c39 |

1. `stang.py`: gardinstången sitter uppe redan i det tomma rummet (D1s, M1s).
2. `klipp.sh d1 <adress>` och så vidare: hämtar klippen och delar dem i rutor (k_d1 … k_m4).
3. `ljusfix.py`, `ljusfix_m.py`: jämnt ljus på väggen mellan soffan och lampan i steg 4.
4. `satt.py D 1` … `satt.py M 5`: lägger bara det som rör sig ovanpå de låsta 4K-bilderna, 120 rutor per steg. Soffa, vägg och golv
   kommer alltid från stillbilden. Tavlorna och kvällsljuset (steg 5) görs här, utan AI (kräver D5t/M5t = A2k/P2k i samma storlek).
   Pläden och kuddarna på datorn dyker upp mitt i luften i klippet; skriptet låter dem glida in uppifrån.
   Mellanrutorna räknas med DeepFlow: `pip install --no-deps --target cvc opencv-contrib-python-headless` och `CVC=cvc python3 satt.py D 1`.
5. `koda.sh D`, `koda.sh M`: sajtens filer i `assets/video/` (48 rutor per sekund, 2,5 s per steg i båda formaten).
