# Nya filmen på startsidan (21 dec, steg 1: stillbilder)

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

Steg 2 (inte gjort, väntar på grundarens ja): rörelserna. Gardiner, matta, lampa/vas och textil som klipp på 4 s
(MiniMax H3 2K, 8 krediter per klipp, start- och slutbild ur serien) som läggs över de låsta bilderna med samma masker.
Tavlor och kväll görs utan AI. Rätta samtidigt att "Fråga RumIQ" täcker kortet "Nytt i rummet" på dator.
