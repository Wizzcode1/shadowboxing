---
id: ADR-0002
title: Detekcja pozy w kliencie — MediaPipe Pose Landmarker (tasks-vision)
status: Proposed
date: 2026-11-29
tags: [adr, cv, pose]
---

# ADR-0002: Detekcja pozy w kliencie — MediaPipe Pose Landmarker

## Kontekst
Wykrywanie uników (lewo, prawo, duck) musi działać z niską latencją w pętli gry. Obraz z kamery nie powinien opuszczać komputera. Aplikacja ma być docelowo pakowana jako exe.

## Opcje
- **A. W przeglądarce:** `@mediapipe/tasks-vision` (PoseLandmarker, delegate GPU, WASM fallback).
- **B. Na backendzie:** streaming wideo do serwera (Python/Java) i inferencja tam.
- **C. TensorFlow.js pose-detection (MoveNet/BlazePose na tfjs).**

## Decyzja
**A.** Model domyślny: `pose_landmarker_lite` (latencja), `full` jako opcja konfiguracyjna do porównania. Tryb `VIDEO` (synchronicznie, deterministyczne timestampy) w pętli `requestAnimationFrame`; `numPoses = 1`.
Wynik: 33 landmarki znormalizowane (x, y, z, visibility, presence) + 33 landmarki światowe (metry, środek bioder jako początek układu).
Detekcja uruchamiana poza strefą change detection Angulara (aplikacja zoneless).

## Konsekwencje
- (+) Brak wysyłania wideo, minimalna latencja, prywatność, działa offline i w exe.
- (+) Brak backendu dla CV.
- (−) Wydajność zależy od GPU użytkownika — potrzebny pomiar FPS/latencji i tryb fallback.
- (−) Oś z (głębia) jest zaszumiona — rozróżnianie ciosów w osi kamery to ryzyko na etap 4 (spike przed etapem 4).
- Python/backend dla CV tylko offline (przyszłe ML, analiza w etapie 7).
