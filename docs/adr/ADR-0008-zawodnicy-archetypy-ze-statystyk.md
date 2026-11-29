---
id: ADR-0008
title: Zawodnicy — zmienione nazwiska, archetypy wyliczane ze statystyk UFC, rozkład typów ciosów z literatury
status: Proposed
date: 2026-11-29
tags: [adr, dane, gameplay]
---

# ADR-0008: Zawodnicy — archetypy ze statystyk

## Kontekst
Styl przeciwnika ma wynikać z bazy zawodników (np. UFC). Publiczne dane (ufcstats/ufc.com) nie zawierają typów ciosów (prosty/sierp/overhand) — tylko znaczące ciosy wg celu (głowa/korpus/nogi) i pozycji (dystans/klincz/parter), z kopnięciami w tych samych kolumnach. Właściciel akceptuje zmienione nazwiska (np. „Connie McGroger”); wygląd postaci nie musi odwzorowywać zawodnika. Dotyczy MVP 2 — decyzja teraz, bo wpływa na model danych.

## Opcje
- **A. Archetypy wyliczane ze statystyk + globalny rozkład typów ciosów z literatury, modyfikowany archetypem.**
- **B. Ręcznie zdefiniowane archetypy bez danych UFC.**
- **C. Pełne dane o typach ciosów** — niedostępne publicznie.

## Decyzja
**A.**
- Cechy wejściowe (per zawodnik): SLpM, celność, SApM, obrona, średnia nokdaunów / 15 min, udział KO/TKO w wygranych, rozkład głowa/korpus/nogi, udział ciosów z dystansu.
- Parametry przeciwnika (wyjście): tempo, celność, moc, preferencja celu, unikanie/obrona, agresja.
- Typy ciosów: prior z badania 264 nokautów w UFC (prosty tylną ręką ~29%, sierp przednią ~27%, sierp tylną ~24%, podbródkowe i overhandy rzadziej), modyfikowany archetypem (np. wysoka moc → więcej sierpów tylną ręką).
- Nazwiska: mapa zmienionych nazwisk w konfiguracji ETL; build zawiera tylko zmienione nazwiska. Surowe zrzuty statystyk poza gitem (`.gitignore`).

## Konsekwencje
- (+) Styl przeciwnika „czuje” statystyki zawodnika bez nieistniejących danych.
- (+) Mniejsze ryzyko prawne niż przy prawdziwych nazwiskach.
- (−) Typy ciosów są heurystyką, nie danymi — do strojenia w MVP 3.
- (−) Kopnięcia i klincz zaszumiają statystyki bokserskie — ETL filtruje/waży cechy.
