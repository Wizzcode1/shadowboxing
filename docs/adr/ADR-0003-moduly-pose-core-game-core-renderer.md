---
id: ADR-0003
title: Podział na moduły — pose-core, game-core, renderer-three, app; szyna zdarzeń w procesie
status: Proposed
date: 2026-11-29
tags: [adr, architektura, moduly]
---

# ADR-0003: Podział na moduły i szyna zdarzeń w procesie

## Kontekst
Logika detekcji i gry musi być testowalna bez kamery, przeglądarki i renderera, a renderer/silnik może zostać wymieniony (ADR-0001). Każdy krok realizuje Copilot w osobnej sesji — granice modułów muszą być jednoznaczne.

## Opcje
- **A. Monolit Angulara:** logika w serwisach/komponentach Angulara.
- **B. Moduły TS niezależne od frameworka + cienka warstwa Angulara.**
- **C. Broker komunikatów (Kafka/RabbitMQ) między komponentami.**

## Decyzja
**B.** Workspace pnpm z pakietami:
- `pose-core` — czysty TS, bez DOM i frameworka: landmarki → cechy (features) → zdarzenia (`DODGE_LEFT`, `DODGE_RIGHT`, `DUCK`, `TRACKING_LOST`…). Funkcje deterministyczne, sterowane timestampem klatki.
- `game-core` — czysty TS: deterministyczna logika walki (od MVP 2).
- `renderer-three` — wizualizacja (Three.js), konsumuje stan, nie zawiera logiki.
- `app` — Angular (zoneless, Signals): kamera, kalibracja, UI, HUD, spinanie modułów.
- `tools/*` — narzędzia dev (rejestrator, odtwarzacz nagrań, później kompilator zawodników).

Komunikacja: typowana szyna zdarzeń w procesie (Signals/RxJS po stronie app). Bez Kafka/RabbitMQ.

## Konsekwencje
- (+) `pose-core` i `game-core` testowane w Vitest na nagraniach (ADR-0007), bez przeglądarki.
- (+) Wymiana renderera/silnika nie dotyka logiki detekcji.
- (+) Jasne granice zakresu dla kroków Copilota.
- (−) Więcej konfiguracji workspace na starcie (etap 0).
- Reguła: `pose-core` i `game-core` nie importują Angulara, Three.js ani API przeglądarki.
