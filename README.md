# ShadowBoxing

[![CI](https://github.com/Wizzcode1/shadowboxing/actions/workflows/ci.yml/badge.svg)](https://github.com/Wizzcode1/shadowboxing/actions/workflows/ci.yml)

Aplikacja do shadowboxingu w przeglądarce: kamera PC → MediaPipe Pose Landmarker → zdarzenia (uniki) → wizualizacja 3D.
Plan: [`ROADMAP.md`](ROADMAP.md), kontekst dla agentów: [`AGENTS.md`](AGENTS.md).

## Wymagania

- Node.js LTS (zob. `.nvmrc`, `engines` w `package.json`)
- pnpm 12 (`corepack enable` lub `npm i -g pnpm`)
- Windows 11 / PowerShell (skrypty są wieloplatformowe)

## Komendy (z roota)

| Komenda                 | Opis                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------- |
| `pnpm install`          | instalacja zależności                                                                                           |
| `pnpm models:fetch`     | pobranie modeli MediaPipe do `apps/web/public/models/` (wymagane raz przed `pnpm dev`)                          |
| `pnpm dev`              | serwer deweloperski aplikacji (`apps/web`)                                                                      |
| `pnpm lint`             | ESLint dla całego workspace                                                                                     |
| `pnpm test`             | wszystkie testy                                                                                                 |
| `pnpm build`            | build wszystkich pakietów i aplikacji                                                                           |
| `pnpm fighters:compile` | kompilacja `data/raw/fighters.csv` do `data/fighters/fighters.v1.json` (opcje: `--input`, `--aliases`, `--out`) |

## Struktura

- `apps/web` — Angular (zoneless, standalone, Signals)
- `packages/pose-core` — czysty TS (bez DOM i frameworków), logika detekcji
- `packages/game-core` — czysty TS (bez DOM i frameworków, importuje tylko `zod`): kontrakt biblioteki zawodników `sbx-fighters` v1, logika walki
- `tools/fighter-compiler` — narzędzie Node (`tsx`): statystyki zawodników (CSV, poza gitem) → `fighters.v1.json`

Granice importów egzekwuje ESLint (`no-restricted-imports`), zob. ADR-0003.
