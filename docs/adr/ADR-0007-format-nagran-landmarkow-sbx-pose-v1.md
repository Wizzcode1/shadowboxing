---
id: ADR-0007
title: Format nagrań landmarków sbx-pose v1 (JSON Lines) i testy przez odtwarzanie nagrań
status: Proposed
date: 2026-11-29
tags: [adr, dane, testy, kontrakt]
---

# ADR-0007: Format nagrań landmarków `sbx-pose` v1

## Kontekst
Detekcji uników nie da się zweryfikować bez powtarzalnych danych wejściowych. Nie nagrywamy wideo — tylko dane szkieletu (landmarki). Ten sam format ma później posłużyć do ML i odtwarzania (etap 7), ale te funkcje nie wchodzą do MVP 1.

## Opcje
- **A. JSON Lines** (`*.pose.jsonl`, opcjonalnie gzip) — strumieniowy zapis, diff liniami, natywny odczyt w TS/Java/Python.
- **B. Binarny** (Float32Array + nagłówek) — ok. 3× mniejszy, nieczytelny, własny parser.
- **C. Parquet** — dobry do ML, ciężki w przeglądarce.

## Decyzja
**A.** Kontrakt: `contracts/pose-recording.v1.schema.json`.

Linie (pole `type` jako dyskryminator):
- `header` (pierwsza linia): `format:"sbx-pose"`, `v:1`, `landmarkSchema:"mediapipe-pose-33"`, `model`, `mpVersion`, `fps`, `w`, `h`, `displayMirrored`, `stance`, `created`.
- `frame`: `t` (ms od startu nagrania, 1 miejsce po przecinku), `lm` (płaska tablica 33×[x,y,z,visibility,presence], znormalizowane), `wlm` (płaska tablica 33×[x,y,z], metry) lub `lm:null` przy braku osoby.
- `cue`: `t`, `label` — moment wyświetlenia podpowiedzi przez rejestrator (np. „UNIK W LEWO”).
- `mark`: `t`, `label`, `src:"hotkey"` — ręczne oznaczenie.

Zasady:
- Współrzędne zapisywane surowe (obraz nielustrzany); lustro tylko w wyświetlaniu.
- Zaokrąglenie do 4 miejsc po przecinku; brak `presence` → `null`.
- Etykiety v1: `DODGE_LEFT`, `DODGE_RIGHT`, `DUCK`, `NEUTRAL` (lewo/prawo z perspektywy użytkownika).
- Wersjonowanie: pola dodawane = zgodne w v1 (czytniki ignorują nieznane); zmiana łamiąca = v2.
- Lokalizacja: `testdata/pose/<scenariusz>/*.pose.jsonl.gz` + README scenariusza. Zapis z przeglądarki przez File System Access API, bez backendu. Brak danych obrazu.
- Testy: odtwarzacz podaje klatki do `pose-core` w oryginalnych timestampach; zdarzenia porównywane z `cue`/`mark` w oknie tolerancji; metryki: precision, recall, opóźnienie wykrycia.

## Konsekwencje
- (+) Deterministyczne testy detekcji w Vitest, kryteria akceptacji MVP 1 mierzalne.
- (+) Gotowe dane pod przyszłe ML i odtwarzanie szkieletu (bez implementacji teraz).
- (+) Nagrania przenośne przy ewentualnej migracji silnika (ADR-0001).
- (−) Ok. 2 KB na klatkę (~3 MB/min przed kompresją) — nagrania testowe muszą być krótkie (10–30 s).
