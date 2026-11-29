---
id: ADR-0004
title: Brak backendu w MVP 1; dane zawodników jako statyczny JSON z ETL w TS; Java/Spring Boot dopiero dla usług online
status: Proposed
date: 2026-11-29
tags: [adr, backend, dane]
---

# ADR-0004: Brak backendu w MVP 1, statyczne dane, Java później

## Kontekst
MVP 1 (uniki) działa w całości w kliencie. Dane zawodników (MVP 2) zmieniają się rzadko. Aplikacja ma działać jako exe offline. Pierwotny stack zakładał Spring Boot, MongoDB i ewentualnie Kafka/RabbitMQ.

## Opcje
- **A. Bez backendu w runtime:** ETL w TS generuje wersjonowany statyczny JSON dołączany do buildu; backend Java dopiero dla funkcji online.
- **B. Lokalny Spring Boot + MongoDB w runtime,** frontend przez REST.
- **C. ETL w Javie od MVP 2** (CLI), runtime bez backendu.

## Decyzja
**A.**
- MVP 1: brak backendu i bazy danych.
- MVP 2: `tools/fighter-compiler` w TS (Node) — surowe statystyki → profile/archetypy → `fighters.v1.json`, walidowany JSON Schema; typy współdzielone z `game-core`.
- Java 25 + Spring Boot: dopiero przy usługach online (konta, rankingi, zapis w chmurze, zbieranie danych do ML, multiplayer) — osobny ADR w tym momencie.
- MongoDB: nieużywane w runtime; decyzja o bazie przy pierwszym backendzie.
- Kafka/RabbitMQ: odrzucone (brak rozproszonego przepływu).

## Konsekwencje
- (+) Prostszy build exe, brak drugiego runtime'u, działanie offline.
- (+) Jeden język w MVP 1–3, typy dzielone między ETL a grą.
- (−) Odłożona nauka Javy/Springa w tym projekcie do etapu z usługami online.
- Kontrakt danych zawodników w JSON Schema pozwoli później wygenerować typy Javy bez zmiany formatu.
