---
id: ADR-0001
title: Platforma — aplikacja webowa (TS/Angular), pakowanie desktop w etapie 6, bramka decyzji o silniku przed MVP 3
status: Proposed
date: 2026-11-29
tags: [adr, architektura, platforma]
---

# ADR-0001: Platforma — web (TS/Angular) z bramką decyzji o silniku

## Kontekst
Aplikacja wymaga kamery, detekcji pozy w czasie rzeczywistym i wizualizacji przeciwnika 3D. Docelowo exe (ew. Steam, etap 6). Stack autora: Java/Spring/Angular/TS. Kod pisze GitHub Copilot w IntelliJ. Na start priorytet: działająca kamera + jakakolwiek wizualizacja. W przyszłości możliwa potrzeba realistycznych postaci i rozbudowanych animacji.

## Opcje
- **A. Web:** Angular + TypeScript + Three.js + MediaPipe JS; pakowanie desktop (Electron/Tauri) w etapie 6.
- **B. Silnik gry:** Unity 6 (C#, MediaPipe Unity Plugin, Mecanim) — wyższy sufit realizmu, nowy ekosystem, wolniejszy start.
- **C. Angular + lokalny Spring Boot jako runtime (jpackage)** — wartość edukacyjna, brak wartości dla pętli gry, dwa runtime'y do spakowania.

## Decyzja
**A.** Kod w TS dzielony na moduły niezależne od frameworka (ADR-0003), żeby ewentualna migracja renderera/silnika nie wymagała przepisywania logiki detekcji.
**Bramka:** przed startem MVP 3 wykonujemy spike Unity i zapisujemy ADR „silnik docelowy” (kontynuacja A albo migracja do B).
Format pakowania desktop wybieramy w etapie 6; preferencja wstępna: Electron (przewidywalny Chromium, mniej problemów z overlay Steama niż WebView2).

## Konsekwencje
- (+) Najszybszy start, stack autora, najlepsze wsparcie Copilota (TS), testy w Vitest.
- (+) Brak backendu w MVP 1 (ADR-0004).
- (−) Sufit realizmu niższy niż w silnikach gier; maszyna stanów animacji/IK do napisania samodzielnie.
- (−) GPU współdzielone przez inferencję pozy i render — wymaga pomiaru FPS.
- Migracja do B oznacza przepisanie `game-core` i renderera; `pose-core` przenosi się dzięki kontraktowi i nagraniom testowym (ADR-0007).
