# ROADMAP — ShadowBoxing

Aplikacja do shadowboxingu: kamera PC wykrywa ruch ciała, na ekranie przeciwnik atakuje w stylu opartym na statystykach zawodników.

**Zasady**
- ID kroków są stałe. Nowe kroki dostają nowe ID, istniejących nie przenumerowujemy.
- Tag `[MVP1]` / `[MVP2]` = krok wchodzi do MVP 1 / MVP 2. `[MANUAL]` = krok dla człowieka, nie dla Copilota.
- Nic z etapu n+1 nie wchodzi do etapu n.
- Każdy krok = jedna sesja Copilota: `/do-task <ID>`, specyfikacja w `docs/tasks/<ID>-*.md`.
- Decyzje architektoniczne: `docs/adr/`. Specyfikacje: `docs/mvp1-spec.md` (MVP 1), `docs/mvp2-spec.md` (MVP 2).

---

## Etap 0 — Fundamenty `[MVP1]`

- [x] **0.1** Workspace pnpm, aplikacja Angular, Vitest, lint, granice modułów `[MVP1]` — `docs/tasks/0.1-workspace-setup.md`
- [x] **0.2** CI w GitHub Actions (lint, test, build) `[MVP1]` — `docs/tasks/0.2-ci.md`
- [x] **0.3** Kontrakt nagrań `sbx-pose` v1: typy, schema, parser, zapis, walidator CLI `[MVP1]` — `docs/tasks/0.3-pose-recording-contract.md`
- [x] **0.4** Kamera + MediaPipe Pose Landmarker + nakładka szkieletu + licznik FPS `[MVP1]` — `docs/tasks/0.4-camera-mediapipe.md`
- [x] **0.5** Rejestrator nagrań (tryb podpowiedzi i tryb hotkey) `[MVP1]` — `docs/tasks/0.5-recorder.md`
- [x] **0.6** Odtwarzanie nagrań i metryki detekcji (precision, recall, opóźnienie) `[MVP1]` — `docs/tasks/0.6-replay-eval.md`
- [x] **0.7** Nagranie zestawu testowego `[MVP1]` `[MANUAL]` — `docs/tasks/0.7-record-fixtures.md`

## MVP 1 — Wykrywanie uników (lewo, prawo, duck)

- [x] **1.1** Kalibracja pozycji neutralnej `[MVP1]` — `docs/tasks/1.1-calibration.md`
- [x] **1.2** Ekstrakcja cech i wygładzanie (One Euro) `[MVP1]` — `docs/tasks/1.2-features.md`
- [x] **1.3** Detektor uników (maszyna stanów z histerezą) + podgląd zdarzeń w aplikacji `[MVP1]` — `docs/tasks/1.3-dodge-detector.md`
- [x] **1.4** Strojenie progów na nagraniach + bramka metryk w testach i CI `[MVP1]` — `docs/tasks/1.4-tuning.md`
- [x] **1.5** „Ludzik” 3D w Three.js + wskaźnik uniku `[MVP1]` — `docs/tasks/1.5-renderer-stick-figure.md`
- [x] **1.6** Ocena kadru, utrata śledzenia, komunikaty dla użytkownika `[MVP1]` — `docs/tasks/1.6-frame-quality.md`

---

## MVP 2 — Przeciwnik atakuje (tylko on bije), sygnalizacja trafienia

**Warunek wejścia:** `pnpm test` zielone, w tym bramka metryk z 1.4 (`docs/tuning/1.4-results.md`). Stan 2026-11-30: `pnpm eval:pose` — recall 0.31, precision 0.58 na zestawie kontrolnym → **niespełniony**; krok 2.1 zależy od 1.4.

- [ ] **2.1** Pakiet `game-core` + kontrakt `sbx-fighters` v1 (Zod, JSON Schema), granice modułów `[MVP2]` — `docs/tasks/2.1-game-core-fighters-contract.md`
- [ ] **2.2** Kompilator zawodników `tools/fighter-compiler`: CSV → parametry, archetyp, mix ciosów → `fighters.v1.json` `[MVP2]` — `docs/tasks/2.2-fighter-compiler.md`
- [ ] **2.3** Dane zawodników, zmienione nazwiska, biblioteka `data/fighters/fighters.v1.json` `[MVP2]` `[MANUAL]` — `docs/tasks/2.3-fighter-library-data.md`
- [ ] **2.4** Planer ataków przeciwnika (PRNG z seedem, tempo, kombinacje, rodzaje ciosów) `[MVP2]` — `docs/tasks/2.4-attack-planner.md`
- [ ] **2.5** Silnik walki: fazy ciosu, rozstrzyganie trafienie/unik, pauza `[MVP2]` — `docs/tasks/2.5-fight-engine.md`
- [ ] **2.6** Scena walki w Three.js: widok zza pleców, manekin przeciwnika, animacje ciosów, efekt trafienia `[MVP2]` — `docs/tasks/2.6-renderer-fight-scene.md`
- [ ] **2.7** Widok „Walka”: przeciwnik z biblioteki, HUD, sygnalizacja trafienia `[MVP2]` — `docs/tasks/2.7-fight-view.md`
- [ ] **2.8** Playtest walki i notatki strojenia `[MVP2]` `[MANUAL]` — `docs/tasks/2.8-playtest.md`

---

## Kolejne etapy (zarys — szczegóły po zamknięciu MVP 2)

- **MVP 3** — Polishing: rundy (liczba, czas), wybór przeciwnika, lepsze wizualizacje. **Bramka przed startem:** spike Unity → ADR „silnik docelowy” (ADR-0001).
- **Etap 4** — Odczyt naszych ciosów (prosty, sierp, lewa/prawa), obrażenia przeciwnika. **Bramka przed startem:** spike rozpoznawania ciosów z jednej kamery.
- **Etap 5** — Więcej ciosów, blokady strefowe.
- **Etap 6** — Aplikacja exe, ewentualnie Steam (wybór Electron/Tauri).
- **Etap 7** — Analiza błędnych ciosów, odtwarzanie wizualizacji z nagrań.
- **Przyszłość** — tryb ML (poprawny/niepoprawny cios), VR, 2 kamery, czujniki DIY, multiplayer, usługi online (Java/Spring Boot).
