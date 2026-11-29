---
description: Zrealizuj jeden krok z ROADMAP.md na podstawie pliku docs/tasks/<ID>-*.md i odhacz go.
---

Zrealizuj krok **${input:stepNumber:Numer kroku z ROADMAP (np. 0.1)}** z `ROADMAP.md`.

## Przebieg

1. **Kontekst:** Otwórz `docs/tasks/${input:stepNumber}-*.md` (główne źródło wymagań), `AGENTS.md` oraz ADR-y i dokumenty wskazane w pliku kroku (np. `docs/mvp1-spec.md`).
   - Jeśli plik kroku nie istnieje albo krok ma tag `[MANUAL]` — zatrzymaj się i poinformuj użytkownika.
   - Sprawdź pole `depends_on`: jeśli któryś krok zależny nie jest odhaczony w `ROADMAP.md`, zgłoś to przed rozpoczęciem.
2. **Plan (krótko):** Wypisz pliki do utworzenia/zmiany — wyłącznie w granicach sekcji „Zakres” i modułów z `AGENTS.md`.
3. **Implementacja:** Czysty, idiomatyczny kod zgodny z konwencjami repo. Bez placeholderów/TODO w logice kroku. Nie ruszaj niczego z sekcji „Poza zakresem”.
4. **Weryfikacja:** Uruchom komendy z sekcji „Testy” pliku kroku oraz `pnpm lint`, `pnpm test`, `pnpm build`. Jeśli terminal jest niedostępny — wypisz dokładne komendy do uruchomienia.
5. **Roadmapa:** Zmień `- [ ] **${input:stepNumber}**` na `- [x] **${input:stepNumber}**` w `ROADMAP.md` **tylko** jeśli wszystkie kryteria akceptacji są spełnione.
6. **Commit:** `type(scope): [${input:stepNumber}] krótki opis` (Conventional Commits, po angielsku).

## Raport końcowy (po polsku)
- **Zrobione:** 2–5 zdań.
- **Kryteria akceptacji:** lista z pliku kroku, każde ✅ / ❌ / ⚠️ z jednym zdaniem uzasadnienia.
- **Walidacja:** jakie komendy uruchomiono i z jakim wynikiem.
- **Odstępstwa i nowe zależności:** co i dlaczego (albo „brak”).
- **Ręczna weryfikacja:** co użytkownik musi sprawdzić sam (np. kamera, FPS).
- **Pytania / ryzyka dla planisty:** jeśli są.
- **Commit:** hash i wiadomość.
