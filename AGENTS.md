# AGENTS.md — ShadowBoxing

Główny kontekst dla agentów AI (GitHub Copilot). Czytaj przed każdym krokiem.

## Projekt
Aplikacja do shadowboxingu w przeglądarce (później exe). Kamera PC → MediaPipe Pose Landmarker → landmarki → zdarzenia (uniki) → wizualizacja 3D.
Aktualny etap: **Etap 0 + MVP 1** (wykrywanie uników). Plan: `ROADMAP.md`. Specyfikacja MVP 1: `docs/mvp1-spec.md`.

## Decyzje obowiązujące (ADR)
ADR-y w `docs/adr/` w statusie Proposed lub Accepted są wiążące. Najważniejsze:
- ADR-0001 web (TS/Angular), bez silnika gry na tym etapie.
- ADR-0002 detekcja pozy w kliencie, `@mediapipe/tasks-vision`, bez backendu.
- ADR-0003 moduły i granice importów (poniżej).
- ADR-0004 brak backendu i bazy danych. ADR-0005 brak gRPC i komunikacji sieciowej.
- ADR-0006 Three.js do wizualizacji. ADR-0007 format nagrań `sbx-pose` v1.

## Struktura repo
```
/
├─ apps/web/                  Angular (zoneless, standalone, Signals): kamera, UI, kalibracja, spinanie modułów
├─ packages/pose-recording/   kontrakt sbx-pose v1: typy, schema, parser, zapis, gzip, CLI walidacji, replay
├─ packages/pose-core/        czysty TS: kalibracja, cechy, detektor uników, ocena kadru, metryki ewaluacji
├─ packages/renderer-three/   wizualizacja Three.js (od kroku 1.5)
├─ contracts/                 wygenerowane JSON Schema kontraktów
├─ testdata/pose/<scenariusz>/  nagrania *.pose.jsonl.gz + README scenariusza
└─ docs/                      adr/, tasks/, mvp1-spec.md, tuning/
```
Nie twórz pakietów spoza tej listy (np. `game-core` należy do MVP 2).

## Granice modułów (twarde reguły)
- `pose-core` i `pose-recording`: **bez** Angulara, Three.js, DOM. `tsconfig` bez `lib: DOM`. Dozwolone: standardowa biblioteka ES, `CompressionStream`/`DecompressionStream` (globalne w Node i przeglądarce).
- `pose-core` może importować tylko typy/funkcje z `pose-recording`.
- `renderer-three`: tylko wizualizacja; nie zawiera logiki detekcji ani gry; przyjmuje gotowe dane (`PoseFrame`, stan detektora).
- `apps/web`: jedyne miejsce z Angularem, kamerą (`getUserMedia`) i MediaPipe.
- Granice egzekwuje ESLint (`no-restricted-imports`) — nie wyłączaj tych reguł.

## Stack i wersje
- Node LTS, pnpm (workspaces), TypeScript `strict`.
- Angular: najnowsza stabilna wersja; aplikacja zoneless (domyślna od Angular 21), standalone components, Signals, nowa składnia control flow. Bez NgModules, bez zone.js.
- Testy: Vitest (Angular CLI `ng test` dla `apps/web`, czysty Vitest dla pakietów).
- `@mediapipe/tasks-vision` (PoseLandmarker), model i pliki WASM serwowane lokalnie — **bez CDN**.
- Three.js (`three/webgpu`, WebGPURenderer z fallbackiem WebGL2).
- Zod (schematy kontraktów + eksport JSON Schema).
- Nowe zależności: tylko te wymienione w pliku kroku; każdą inną uzasadnij w raporcie końcowym.

## Komendy (root)
- `pnpm install` — instalacja
- `pnpm dev` — serwer deweloperski aplikacji
- `pnpm lint` — ESLint dla całego workspace
- `pnpm test` — wszystkie testy
- `pnpm build` — build wszystkich pakietów i aplikacji
- Kolejne skrypty (np. `pose:validate`, `eval:pose`, `pose:features`) dodają konkretne kroki — opis w pliku kroku.

Środowisko deweloperskie: Windows 11, IntelliJ IDEA. Skrypty muszą działać w PowerShell (bez bashizmów; używaj skryptów Node/`tsx`, nie `sh`).

## Konwencje
- Kod, identyfikatory, komentarze, commity: po angielsku. Teksty UI: po polsku.
- Logika w funkcjach czystych, deterministycznych, sterowanych timestampem klatki (`t` w ms) — nigdy `Date.now()` w `pose-core`.
- Lewo/prawo zawsze **z perspektywy użytkownika**. Dane z kamery zapisywane surowe (nielustrzane); lustro tylko przy wyświetlaniu.
- Konfiguracja detekcji jako jeden typowany obiekt z wartościami domyślnymi; żadnych magicznych liczb rozsianych po kodzie.
- Commity: Conventional Commits z ID kroku, np. `feat(pose-core): [1.3] add dodge state machine`.

## Definition of Done (każdy krok)
1. Spełnione wszystkie kryteria akceptacji z pliku kroku.
2. `pnpm lint`, `pnpm test`, `pnpm build` przechodzą.
3. Nowa logika ma testy jednostkowe; brak placeholderów/TODO w logice kroku.
4. Nic spoza zakresu kroku nie zostało zaimplementowane.
5. Raport końcowy (format w `.github/prompts/do-task.prompt.md`).

## Czego nie robić
- Backend, baza danych, Kafka/RabbitMQ, gRPC, wywołania sieciowe w runtime.
- Wysyłanie lub zapisywanie obrazu z kamery (zapisujemy tylko landmarki).
- Funkcje z kolejnych etapów (przeciwnik, ciosy, rundy, modele Mixamo, exe).
- Zmiana formatu `sbx-pose` bez nowego ADR.
