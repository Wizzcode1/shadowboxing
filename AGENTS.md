# AGENTS.md — ShadowBoxing

Główny kontekst dla agentów AI (GitHub Copilot). Czytaj przed każdym krokiem.

## Projekt
Aplikacja do shadowboxingu w przeglądarce (później exe). Kamera PC → MediaPipe Pose Landmarker → landmarki → zdarzenia (uniki) → walka z przeciwnikiem → wizualizacja 3D.
Aktualny etap: **MVP 2** (przeciwnik z biblioteki atakuje, sygnalizacja trafienia). Plan: `ROADMAP.md`. Specyfikacje: `docs/mvp1-spec.md` (uniki, nadal obowiązuje), `docs/mvp2-spec.md` (walka, dane zawodników).

## Decyzje obowiązujące (ADR)
ADR-y w `docs/adr/` w statusie Proposed lub Accepted są wiążące. Najważniejsze:
- ADR-0001 web (TS/Angular), bez silnika gry na tym etapie.
- ADR-0002 detekcja pozy w kliencie, `@mediapipe/tasks-vision`, bez backendu.
- ADR-0003 moduły i granice importów (poniżej).
- ADR-0004 brak backendu i bazy danych. ADR-0005 brak gRPC i komunikacji sieciowej.
- ADR-0006 Three.js do wizualizacji. ADR-0007 format nagrań `sbx-pose` v1.
- ADR-0004 + ADR-0008: zawodnicy jako statyczny `fighters.v1.json` z kompilatora w TS; zmienione nazwiska, archetypy ze statystyk.

## Struktura repo
```
/
├─ apps/web/                  Angular (zoneless, standalone, Signals): kamera, UI, kalibracja, spinanie modułów
├─ packages/pose-recording/   kontrakt sbx-pose v1: typy, schema, parser, zapis, gzip, CLI walidacji, replay
├─ packages/pose-core/        czysty TS: kalibracja, cechy, detektor uników, ocena kadru, metryki ewaluacji
├─ packages/renderer-three/   wizualizacja Three.js: figura użytkownika (1.5), scena walki i manekin przeciwnika (2.6)
├─ packages/game-core/        czysty TS: kontrakt sbx-fighters v1, planer ataków, silnik walki (od 2.1)
├─ tools/fighter-compiler/    Node/tsx: CSV statystyk → data/fighters/fighters.v1.json (od 2.2)
├─ data/fighters/             skompilowana biblioteka zawodników (w gicie); data/raw/ — surowe dane, poza gitem
├─ contracts/                 wygenerowane JSON Schema kontraktów
├─ testdata/pose/<scenariusz>/  nagrania *.pose.jsonl.gz + README scenariusza
└─ docs/                      adr/, tasks/, mvp1-spec.md, mvp2-spec.md, tuning/
```
Nie twórz pakietów spoza tej listy.

## Granice modułów (twarde reguły)
- `pose-core` i `pose-recording`: **bez** Angulara, Three.js, DOM. `tsconfig` bez `lib: DOM`. Dozwolone: standardowa biblioteka ES, `CompressionStream`/`DecompressionStream` (globalne w Node i przeglądarce).
- `pose-core` może importować tylko typy/funkcje z `pose-recording`.
- `game-core`: te same zakazy co `pose-core` (bez Angulara, Three.js, DOM, `node:*` w `src/`); importuje tylko `zod`. **Nie importuje** `pose-core`, `pose-recording` ani `renderer-three` — obrona wchodzi jako własny typ `DefenseState`, mapowanie ze stanu detektora robi `apps/web`.
- `tools/*`: narzędzia Node (dozwolone `node:*`); mogą importować `game-core`/`pose-recording`; bez Angulara, Three.js, MediaPipe.
- `renderer-three`: tylko wizualizacja; nie zawiera logiki detekcji ani gry; przyjmuje gotowe dane (`PoseFrame`, `PoseViewState`, `OpponentViewState`); nie importuje `pose-core` ani `game-core`.
- `apps/web`: jedyne miejsce z Angularem, kamerą (`getUserMedia`) i MediaPipe; spina detektor → silnik walki → renderer.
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
- Kolejne skrypty (np. `pose:validate`, `eval:pose`, `pose:features`, `contracts:generate`, `fighters:compile`) dodają konkretne kroki — opis w pliku kroku.

Środowisko deweloperskie: Windows 11, IntelliJ IDEA. Skrypty muszą działać w PowerShell (bez bashizmów; używaj skryptów Node/`tsx`, nie `sh`).

## Konwencje
- Kod, identyfikatory, komentarze, commity: po angielsku. Teksty UI: po polsku.
- Logika w funkcjach czystych, deterministycznych, sterowanych timestampem klatki (`t` w ms) — nigdy `Date.now()` w `pose-core` i `game-core`. Losowość w `game-core` tylko z PRNG z jawnym seedem (bez `Math.random()`).
- Lewo/prawo zawsze **z perspektywy użytkownika** (także strona nadejścia ciosu przeciwnika). Dane z kamery zapisywane surowe (nielustrzane); lustro tylko przy wyświetlaniu.
- Konfiguracja detekcji i walki jako typowane obiekty z wartościami domyślnymi (`DodgeDetectorConfig`, `FightConfig`, `CompilerConfig`…); żadnych magicznych liczb rozsianych po kodzie.
- Dane zawodników: w repozytorium tylko zmienione nazwiska (ADR-0008); prawdziwe nazwiska i surowe statystyki wyłącznie w `data/raw/` (poza gitem).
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
- Funkcje z kolejnych etapów: rundy i czas rundy, ekran wyboru przeciwnika, modele/animacje Mixamo (MVP 3); ciosy użytkownika, obrażenia, blokady (etap 4+); exe.
- Pobieranie danych zawodników z internetu w runtime lub w buildzie (scraping).
- Zmiana formatu `sbx-pose` lub `sbx-fighters` bez nowego ADR.
