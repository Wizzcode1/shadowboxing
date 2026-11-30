# ROADMAP — ShadowBoxing

Aplikacja do shadowboxingu: kamera PC wykrywa ruch ciała, na ekranie przeciwnik atakuje w stylu opartym na statystykach zawodników.

**Zasady**
- ID kroków są stałe. Nowe kroki dostają nowe ID, istniejących nie przenumerowujemy.
- Tag `[MVP1]` = krok wchodzi do MVP 1. `[MANUAL]` = krok dla człowieka, nie dla Copilota.
- Nic z etapu n+1 nie wchodzi do etapu n.
- Każdy krok = jedna sesja Copilota: `/do-task <ID>`, specyfikacja w `docs/tasks/<ID>-*.md`.
- Decyzje architektoniczne: `docs/adr/`. Specyfikacja MVP 1: `docs/mvp1-spec.md`.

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
- [ ] **1.3** Detektor uników (maszyna stanów z histerezą) + podgląd zdarzeń w aplikacji `[MVP1]` — `docs/tasks/1.3-dodge-detector.md`
- [ ] **1.4** Strojenie progów na nagraniach + bramka metryk w testach i CI `[MVP1]` — `docs/tasks/1.4-tuning.md`
- [ ] **1.5** „Ludzik” 3D w Three.js + wskaźnik uniku `[MVP1]` — `docs/tasks/1.5-renderer-stick-figure.md`
- [ ] **1.6** Ocena kadru, utrata śledzenia, komunikaty dla użytkownika `[MVP1]` — `docs/tasks/1.6-frame-quality.md`

---

## Kolejne etapy (zarys — szczegóły po zamknięciu MVP 1)

- **MVP 2** — Przeciwnik z biblioteki atakuje (tylko on bije), sygnalizacja trafienia; `game-core`, kompilator zawodników w TS (ADR-0004, ADR-0008).
- **MVP 3** — Polishing: rundy (liczba, czas), wybór przeciwnika, lepsze wizualizacje. **Bramka przed startem:** spike Unity → ADR „silnik docelowy” (ADR-0001).
- **Etap 4** — Odczyt naszych ciosów (prosty, sierp, lewa/prawa), obrażenia przeciwnika. **Bramka przed startem:** spike rozpoznawania ciosów z jednej kamery.
- **Etap 5** — Więcej ciosów, blokady strefowe.
- **Etap 6** — Aplikacja exe, ewentualnie Steam (wybór Electron/Tauri).
- **Etap 7** — Analiza błędnych ciosów, odtwarzanie wizualizacji z nagrań.
- **Przyszłość** — tryb ML (poprawny/niepoprawny cios), VR, 2 kamery, czujniki DIY, multiplayer, usługi online (Java/Spring Boot).
