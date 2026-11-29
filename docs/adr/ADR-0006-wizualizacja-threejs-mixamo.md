---
id: ADR-0006
title: Wizualizacja — Three.js (WebGPURenderer z fallbackiem WebGL2) + modele i animacje glTF (Mixamo)
status: Proposed
date: 2026-11-29
tags: [adr, rendering, 3d]
---

# ADR-0006: Wizualizacja — Three.js + Mixamo

## Kontekst
Przeciwnik ma być 3D (nie 2D). Na start ważne: działająca kamera i jakakolwiek wizualizacja. W przyszłości możliwe wymagania realistycznych postaci i rozbudowanych animacji (decyzja o silniku: bramka w ADR-0001).

## Opcje
- **A. Three.js** — lekki renderer, największy ekosystem, WebGPURenderer z fallbackiem WebGL2; animacje: AnimationMixer, retargeting przez SkeletonUtils; maszyna stanów/IK do napisania.
- **B. Babylon.js** — pełniejszy silnik webowy (fizyka, GUI, Inspector, animacje), TS-first, większy bundle.
- **C. 2D (PixiJS/sprite'y)** — odrzucone przez właściciela projektu.

## Decyzja
**A.** Format assetów: glTF/GLB. Źródło na start: postacie i animacje Mixamo (royalty-free, także komercyjnie, gdy osadzone w grze). Renderer nie zawiera logiki gry (ADR-0003).
W MVP 1 wizualizacja minimalna: podgląd kamery, nakładka szkieletu, prosty przeciwnik/manekin.

## Konsekwencje
- (+) Szybki start, mały bundle, łatwe do wymiany (renderer odseparowany).
- (−) Realizm ograniczony; blend trees/IK/stany animacji trzeba zbudować samodzielnie.
- (−) Ready Player Me nie wchodzi w grę (serwis zamknięty 31.01.2026).
- Przy wymaganiu wysokiego realizmu: ponowna ocena w bramce przed MVP 3 (Unity + ewentualnie MetaHuman, licencja dopuszcza inne silniki).
