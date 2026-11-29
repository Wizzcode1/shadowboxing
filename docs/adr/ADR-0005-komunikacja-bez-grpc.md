---
id: ADR-0005
title: Komunikacja — bez gRPC; REST/WebSocket dopiero przy backendzie
status: Proposed
date: 2026-11-29
tags: [adr, komunikacja]
---

# ADR-0005: Komunikacja bez gRPC

## Kontekst
Brief dopuszczał gRPC zamiast REST tam, gdzie adekwatne. Klient działa w przeglądarce/Electronie, jeden użytkownik, brak backendu w MVP 1 (ADR-0004).

## Opcje
- **A. gRPC-Web** — wymaga proxy (np. Envoy) lub protokołu Connect, generacji kodu z protobuf.
- **B. REST (+ WebSocket dla strumieni)** — natywnie w przeglądarce, bez proxy.
- **C. Brak komunikacji sieciowej w MVP** — wszystko w procesie klienta.

## Decyzja
**C** w MVP 1–3. Gdy pojawi się backend: **B** (REST, WebSocket dla zdarzeń czasu rzeczywistego).
gRPC rozważamy wyłącznie dla komunikacji serwer–serwer (np. Java ↔ Python ML) — osobny ADR, jeśli wystąpi.

## Konsekwencje
- (+) Zero infrastruktury (proxy, protoc) na start.
- (+) Brak latencji sieciowej w pętli gry.
- (−) Brak kontraktu protobuf — kontrakty utrzymujemy w JSON Schema (ADR-0004, ADR-0007).
