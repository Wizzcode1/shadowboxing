# Instrukcje dla GitHub Copilot — ShadowBoxing

Pełny kontekst projektu: `AGENTS.md` (architektura, granice modułów, komendy, Definition of Done). Nie dubluj tamtych reguł — stosuj je.

## Zasady sesji
- Jedna sesja = jeden krok z `ROADMAP.md`, uruchamiany przez `/do-task <ID>`.
- Źródło wymagań: `docs/tasks/<ID>-*.md`. Realizuj dokładnie sekcję „Zakres”; sekcja „Poza zakresem” jest zakazana.
- Gdy wymaganie jest niejednoznaczne i blokuje pracę — zatrzymaj się i zadaj pytanie zamiast zgadywać.
- Kroki oznaczone `[MANUAL]` wykonuje człowiek — nie implementuj ich.
- Nie modyfikuj plików w `docs/adr/`, `docs/tasks/`, `AGENTS.md` ani `.github/` (to pliki planisty). Wyjątek: odhaczenie kroku w `ROADMAP.md`.

## Jakość
- Najprostsze poprawne rozwiązanie spełniające kryteria. Bez spekulatywnych abstrakcji „na przyszłość”.
- Jeśli używasz skilla ponytail: komentarze `ponytail:` dozwolone wyłącznie jako notatka o możliwej rozbudowie; nigdy jako zamiennik wymaganej logiki.
- Testy przed odhaczeniem kroku. Nie osłabiaj ani nie usuwaj istniejących testów, żeby przeszły.

## Komunikacja
- Kod i commity po angielsku, raport końcowy dla użytkownika po polsku.
