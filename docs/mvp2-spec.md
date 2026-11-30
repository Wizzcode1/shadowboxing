# Specyfikacja MVP 2 — przeciwnik atakuje, sygnalizacja trafienia

Wspólny kontekst dla kroków 2.1–2.8. Wartości liczbowe oznaczone *(start)* są punktem wyjścia i mogą zostać zmienione po playteście (2.8). Wszystkie wartości *(start)* żyją w typowanych obiektach konfiguracji z wartościami domyślnymi (`FightConfig`, `CompilerConfig`, `FightSceneConfig`) — nigdy jako liczby rozsiane po kodzie.

## 1. Cel i zakres
Użytkownik stoi przed kamerą (jak w MVP 1). Na ekranie stoi przeciwnik 3D wylosowany z biblioteki zawodników i **zadaje ciosy na głowę**. Użytkownik unika ich unikami z MVP 1 (`DODGE_LEFT`, `DODGE_RIGHT`, `DUCK`). Każdy cios kończy się wynikiem `HIT` (trafienie — wyraźny sygnał na ekranie i dźwięk) albo `DODGED`.

W MVP 2:
- tylko przeciwnik bije; brak ciosów użytkownika, obrażeń, punktów życia, nokautów,
- jedna sesja bez rund: start → walka → stop → podsumowanie,
- przeciwnik losowany (bez ekranu wyboru),
- przeciwnik to proceduralny manekin z prymitywów Three.js (bez modeli i animacji Mixamo),
- styl przeciwnika (tempo, kombinacje, rodzaje ciosów, czas zapowiedzi) wynika z biblioteki `fighters.v1.json` kompilowanej ze statystyk (ADR-0004, ADR-0008).

Poza MVP 2 (MVP 3 i dalej): rundy i czas rundy, ekran wyboru przeciwnika, Mixamo/glTF, ciosy na korpus, obrażenia, ciosy użytkownika, blokady, zapis wyników.

## 2. Warunki użycia (NFR)
- Jak w `docs/mvp1-spec.md` §2 (przeglądarka, kamera, kadr, prywatność).
- Wydajność (maszyna deweloperska, model `lite`): całość (inferencja + detektor + silnik walki + render sceny walki) ≥ 25 FPS; `game-core` < 1 ms na klatkę.
- Działanie offline: biblioteka zawodników jest częścią buildu, brak wywołań sieciowych w runtime (ADR-0004, ADR-0005).
- Warunek wejścia: detektor uników spełnia bramkę metryk z kroku 1.4 (`pnpm test` zielone). Gra jest tak dobra, jak detekcja uników — przy słabym recallu użytkownik dostaje `HIT` mimo poprawnego uniku.

## 3. Konwencje
- Lewo/prawo zawsze **z perspektywy użytkownika** (jak w MVP 1).
- Przeciwnik stoi naprzeciwko użytkownika. Jego ręka **przednia** (`LEAD`) i **tylna** (`REAR`) wynikają z jego pozycji:
  - `orthodox` — przednia = lewa ręka przeciwnika = **prawa strona użytkownika**,
  - `southpaw` — przednia = prawa ręka przeciwnika = **lewa strona użytkownika**.
- Strona nadejścia ciosu (`side`, z perspektywy użytkownika): `CENTER` dla prostych, strona ręki przeciwnika dla pozostałych (np. przedni sierp przeciwnika `orthodox` → `RIGHT`).
- Widok walki: kamera **za plecami użytkownika**, lekko nad barkiem; figura użytkownika widziana od tyłu, przeciwnik twarzą do kamery. Lewa strona użytkownika jest po lewej stronie ekranu bez lustra. Widok „Trening” z MVP 1 (lustrzany) pozostaje bez zmian.
- Logika gry (`game-core`): czyste funkcje, deterministyczne, sterowane timestampem klatki `t` (ms) i PRNG z jawnym seedem. Zakaz `Date.now()`, `Math.random()`, `performance.now()` w `game-core`.

## 4. Moduły i granice (uzupełnienie ADR-0003)
| Moduł | Rola w MVP 2 | Może importować |
|---|---|---|
| `packages/game-core` | kontrakt `sbx-fighters` v1, planer ataków, silnik walki | `zod` |
| `tools/fighter-compiler` | CSV → `fighters.v1.json` (Node, `tsx`) | `game-core`, Node API |
| `packages/renderer-three` | scena walki: figura użytkownika + manekin przeciwnika | `three`, `pose-recording` (typy) |
| `apps/web` | widok „Walka”, mapowanie detektor → silnik → renderer, HUD, dźwięk | wszystko powyżej |

- `game-core` **nie importuje** `pose-core`, `pose-recording`, `renderer-three`, Angulara, Three.js, MediaPipe, DOM ani `node:*` (poza `cli/` i `test/`, jeśli powstaną). Obrona wchodzi do silnika jako własny typ `DefenseState`; mapowanie ze stanu detektora robi `apps/web`.
- `renderer-three` **nie importuje** `game-core` — przyjmuje własny typ `OpponentViewState` (mapowanie w `apps/web`, jak `PoseViewState` w 1.5).
- Granice egzekwuje ESLint (`no-restricted-imports`), reguły dopisuje krok 2.1 (game-core, renderer) i 2.2 (tools).

## 5. Dane zawodników

### 5.1 Wejście kompilatora (CSV, poza gitem)
Plik `data/raw/fighters.csv` (katalog `data/raw/` w `.gitignore`), UTF-8, separator `,`, pierwszy wiersz to nagłówek, pola tekstowe mogą być w cudzysłowie (RFC 4180). Kolumny (kolejność dowolna, wszystkie wymagane):

| Kolumna | Typ | Opis |
|---|---|---|
| `sourceId` | tekst | stabilny identyfikator w źródle (np. hash z ufcstats) |
| `name` | tekst | nazwisko w źródle — **nie trafia do wyjścia** |
| `stance` | `Orthodox` \| `Southpaw` \| `Switch` | `Switch` → `orthodox` *(start)* |
| `slpm` | liczba ≥ 0 | znaczące ciosy zadane na minutę |
| `strAcc` | 0–100 | celność znaczących ciosów, % |
| `sapm` | liczba ≥ 0 | znaczące ciosy przyjęte na minutę |
| `strDef` | 0–100 | obrona przed znaczącymi ciosami, % |
| `kd` | liczba całkowita ≥ 0 | nokdauny łącznie |
| `fightMinutes` | liczba > 0 | łączny czas walk w minutach |
| `wins` | liczba całkowita ≥ 0 | wygrane |
| `winsKo` | liczba całkowita ≥ 0 | wygrane przez KO/TKO (≤ `wins`) |
| `sigHead`, `sigBody`, `sigLeg` | liczba ≥ 0 | trafione znaczące ciosy wg celu (łącznie) |
| `sigDistance`, `sigClinch`, `sigGround` | liczba ≥ 0 | trafione znaczące ciosy wg pozycji (łącznie) |

Mapa aliasów: `tools/fighter-compiler/config/aliases.json` (w gicie) — `{ "<sourceId>": { "name": "Connie McGroger" } }`. Zawodnik bez aliasu **nie trafia** do wyjścia (ADR-0008). Duplikat aliasu lub `sourceId` = błąd.

### 5.2 Filtrowanie
Zawodnik jest pomijany (z powodem w raporcie CLI), gdy:
- brak aliasu,
- `fightMinutes < minFightMinutes` = 45 *(start)* (za mało danych),
- udział ciosów z dystansu `sigDistance / (sigDistance + sigClinch + sigGround) < minDistanceShare` = 0.4 *(start)* (styl zapaśniczy — statystyki nie opisują boksu),
- suma `sigHead + sigBody + sigLeg` = 0.

### 5.3 Cechy i parametry
Cechy pochodne:
- `kdPer15 = kd / fightMinutes · 15`,
- `koShare = winsKo / wins` (0 przy `wins = 0`),
- `exchangeRatio = slpm / max(sapm, 0.1)`.

Parametry przeciwnika ∈ [0, 1] jako **ranga percentylowa w populacji po filtrowaniu** (`pct(x) = rank / (n − 1)`, remisy = średnia ranga; dla `n = 1` wynik 0.5). Dzięki temu parametry rozkładają się równomiernie niezależnie od skali źródła.

| Parametr | Wzór | Użycie w MVP 2 |
|---|---|---|
| `tempo` | `pct(slpm)` | odstęp między atakami |
| `accuracy` | `pct(strAcc)` | długość zapowiedzi ciosu |
| `power` | `pct(0.5·pct(kdPer15) + 0.5·pct(koShare))` | mix ciosów, siła sygnału trafienia |
| `defense` | `pct(strDef)` | wybór archetypu (w walce od etapu 4) |
| `aggression` | `pct(exchangeRatio)` | długość i częstość kombinacji |

Preferencja celu: `targets = { head, body, legs }` — udziały `sigHead/sigBody/sigLeg` (suma 1). W MVP 2 tylko informacyjnie (wszystkie ciosy na głowę).

### 5.4 Archetyp
Pierwsza pasująca reguła *(start)*:
1. `power` — `power ≥ 0.7`,
2. `volume` — `tempo ≥ 0.7`,
3. `pressure` — `aggression ≥ 0.65`,
4. `counter` — `defense ≥ 0.65` i `aggression ≤ 0.4`,
5. `technician` — pozostali.

Nazwy po polsku do UI (w `apps/web`): `power` „Nokauter”, `volume` „Wolumen”, `pressure` „Presja”, `counter` „Kontrujący”, `technician` „Technik”.

### 5.5 Mix ciosów
Typy ciosów (`PunchType`) i ręka:

| `PunchType` | Ręka | Rodzaj |
|---|---|---|
| `JAB` | `LEAD` | prosty |
| `CROSS` | `REAR` | prosty |
| `LEAD_HOOK` | `LEAD` | sierp |
| `REAR_HOOK` | `REAR` | sierp |
| `LEAD_UPPERCUT` | `LEAD` | podbródkowy |
| `REAR_UPPERCUT` | `REAR` | podbródkowy |
| `OVERHAND` | `REAR` | overhand (łuk z góry) |

Wyliczenie (suma udziałów = 1):
1. Udział jabów: `jab = clamp(0.30 + 0.15·(tempo − power), 0.15, 0.45)` *(start)*.
2. Pozostałe `1 − jab` wg priora z ADR-0008 (badanie 264 nokautów UFC): `CROSS 0.29`, `LEAD_HOOK 0.27`, `REAR_HOOK 0.24`; rzadsze *(start, założenie)*: `LEAD_UPPERCUT 0.06`, `REAR_UPPERCUT 0.07`, `OVERHAND 0.07`.
3. Mnożniki archetypu na priorze (potem normalizacja do `1 − jab`) *(start)*:

| Archetyp | Mnożniki |
|---|---|
| `power` | `REAR_HOOK ×1.3`, `OVERHAND ×1.6`, `REAR_UPPERCUT ×1.2` |
| `volume` | `CROSS ×1.2`, `LEAD_HOOK ×1.1` |
| `pressure` | `LEAD_HOOK ×1.2`, `REAR_HOOK ×1.2`, `LEAD_UPPERCUT ×1.3`, `REAR_UPPERCUT ×1.3` |
| `counter` | `CROSS ×1.3`, `LEAD_HOOK ×1.2` |
| `technician` | `CROSS ×1.1`, `LEAD_UPPERCUT ×1.2` |

### 5.6 Kontrakt `sbx-fighters` v1
Plik `data/fighters/fighters.v1.json` (w gicie, generowany przez `pnpm fighters:compile`), schema Zod w `game-core`, JSON Schema w `contracts/fighters.v1.schema.json` (generowana przez `pnpm contracts:generate`).

```json
{
  "format": "sbx-fighters",
  "v": 1,
  "fighters": [
    {
      "id": "connie-mcgroger",
      "name": "Connie McGroger",
      "stance": "orthodox",
      "archetype": "power",
      "params": { "tempo": 0.62, "accuracy": 0.48, "power": 0.91, "defense": 0.35, "aggression": 0.7 },
      "targets": { "head": 0.71, "body": 0.18, "legs": 0.11 },
      "punchMix": {
        "JAB": 0.25, "CROSS": 0.19, "LEAD_HOOK": 0.16, "REAR_HOOK": 0.2,
        "LEAD_UPPERCUT": 0.04, "REAR_UPPERCUT": 0.06, "OVERHAND": 0.1
      }
    }
  ]
}
```

Reguły:
- `id` — slug z aliasu (`a-z0-9-`), unikalny; `name` — alias; prawdziwe nazwiska i `sourceId` nie trafiają do pliku.
- Parametry i udziały ∈ [0, 1], zaokrąglone do 3 miejsc; `targets` i `punchMix` sumują się do 1 ± 0.01.
- Zawodnicy posortowani po `id`, JSON z wcięciem 2 spacji i `\n` na końcu, **bez znaczników czasu** — dwa uruchomienia na tych samych danych dają identyczny plik.
- Biblioteka musi mieć ≥ 1 zawodnika. Zmiana formatu wymaga nowego ADR (jak `sbx-pose`).

## 6. Walka (`game-core`)

### 6.1 Wejście i wyjście silnika
- Wejście na klatkę: `FightInput = { t, defense, paused }`, gdzie `defense: DefenseState = 'NONE' | 'DODGE_LEFT' | 'DODGE_RIGHT' | 'DUCK'`.
- Mapowanie w `apps/web`: `NEUTRAL → NONE`; `DODGE_LEFT`/`DODGE_RIGHT`/`DUCK` bez zmian; `TRACKING_LOST → NONE` i `paused = true`; krytyczne ostrzeżenie kadru (1.6) → `paused = true`.
- Wyjście: zdarzenia `FightEvent[]` z klatki oraz migawka `FightState` (§6.6).

### 6.2 Atak i fazy ciosu
Atak = seria 1–3 ciosów. Każdy cios ma fazy (czas gry, ms):

```
telegraphStart ──── TELEGRAPH (zamach) ──── strikeStart ── STRIKE ── impact ── RECOVER ── koniec
               |<──────────── telegraphMs ────────────────────────────>|
                                             |<── strikeMs ──>|          |<─ recoverMs ─>|
```

- `telegraphMs` — czas od początku zapowiedzi do uderzenia (czas na reakcję użytkownika):
  `telegraphMs = lerp(telegraphSlowMs, telegraphFastMs, accuracy)`, `telegraphSlowMs = 1400`, `telegraphFastMs = 900` *(start)*.
- `strikeMs = 150`, `recoverMs = 350` *(start)*.
- Odstęp między atakami (od końca `RECOVER` ostatniego ciosu do zapowiedzi następnego ataku):
  `restMs = lerp(restSlowMs, restFastMs, tempo) · (1 ± restJitter)`, `restSlowMs = 3500`, `restFastMs = 1500`, `restJitter = 0.2` *(start)*.
- Długość serii: `P(≥ 2) = lerp(0.1, 0.6, aggression)`, `P(3 | ≥ 2) = lerp(0.1, 0.5, aggression)` *(start)*.
- Kolejny cios w serii: zapowiedź zaczyna się `comboGapMs = 250` po `impact` poprzedniego; `telegraphMs` kolejnych ciosów = `max(comboTelegraphMinMs, telegraphMs · comboTelegraphFactor)`, `comboTelegraphMinMs = 650`, `comboTelegraphFactor = 0.75` *(start)*. Aktywny jest zawsze najwyżej jeden cios.
- Typ ciosu losowany z `punchMix` zawodnika (PRNG z seedem).
- Pierwszy atak: `startDelayMs = 2000` *(start)* po starcie silnika.

### 6.3 Macierz uników
Unik jest poprawny, gdy stan obrony należy do zbioru dla danego ciosu *(start, konfigurowalna w `FightConfig`)*:

| Cios | Poprawne uniki |
|---|---|
| `JAB`, `CROSS` | `DODGE_LEFT`, `DODGE_RIGHT`, `DUCK` |
| `LEAD_HOOK`, `REAR_HOOK` | `DUCK` |
| `LEAD_UPPERCUT`, `REAR_UPPERCUT` | `DODGE_LEFT`, `DODGE_RIGHT` |
| `OVERHAND` | unik boczny **od** strony nadejścia: `side = LEFT → DODGE_RIGHT`, `side = RIGHT → DODGE_LEFT` |

### 6.4 Rozstrzygnięcie
- Cios jest `DODGED`, gdy istnieje klatka z `t ∈ [impact, impact + lateGraceMs]`, w której stan obrony jest poprawny (§6.3), a wejście w ten stan (początek jego nieprzerwanego trwania) nastąpiło nie wcześniej niż `telegraphStart − campingToleranceMs` tego ciosu.
  - `lateGraceMs = 150` *(start)* kompensuje opóźnienie detekcji.
  - `campingToleranceMs = 300` *(start)*: unik rozpoczęty wcześniej (np. ciągłe stanie w `DUCK`) się nie liczy. Detektor (MVP 1) wchodzi w unik tylko z `NEUTRAL`, więc w serii użytkownik musi wrócić do pozycji neutralnej przed kolejnym unikiem.
- W przeciwnym razie `HIT`, rozstrzygany w pierwszej klatce z `t > impact + lateGraceMs`.
- `DODGED` rozstrzygany w pierwszej klatce spełniającej warunek. Zdarzenie ma `t` klatki rozstrzygnięcia.
- Siła trafienia `power ∈ [0, 1]` = `punchPowerWeight[type] · (0.5 + 0.5·params.power)`; `punchPowerWeight` *(start)*: `JAB 0.5`, `CROSS 1`, sierpy `1`, podbródkowe `0.9`, `OVERHAND 1`. Służy tylko do intensywności sygnału trafienia.

### 6.5 Pauza
- `paused = true` w klatce → silnik przechodzi w `PAUSED` (zdarzenie `FIGHT_PAUSED`), aktywny cios jest **anulowany bez wyniku**, czas gry nie płynie.
- Pierwsza klatka z `paused = false` → `RUNNING` (`FIGHT_RESUMED`), kolejny atak najwcześniej po `resumeDelayMs = 2000` *(start)*.
- Czas gry = suma `Δt` klatek w stanie `RUNNING`; wszystkie terminy faz liczone w czasie gry (luka w strumieniu klatek nie „przeskakuje” ciosów).

### 6.6 Zdarzenia i stan
Zdarzenia (`t` = timestamp klatki):
- `PUNCH_TELEGRAPH` — `{ attackId, punch, hand, side, impactT }` (początek zapowiedzi),
- `PUNCH_RESOLVED` — `{ attackId, punch, result: 'HIT' | 'DODGED', defense, power }`,
- `FIGHT_PAUSED`, `FIGHT_RESUMED`.

`FightState`:
- `status: 'RUNNING' | 'PAUSED'`,
- `current: { attackId, punch, hand, side, phase: 'TELEGRAPH' | 'STRIKE' | 'RECOVER', progress ∈ [0,1], impactT } | null`,
- `stats: { thrown, hits, dodged, byPunch: Record<PunchType, { thrown, hits, dodged }> }` (anulowane ciosy nie są liczone).

### 6.7 Determinizm
Ten sam zawodnik, seed, `FightConfig` i sekwencja `FightInput` → identyczne zdarzenia i stany. PRNG: prosty generator 32-bitowy (np. mulberry32) w `game-core`.

## 7. Wizualizacja (`renderer-three`)
- `createFightScene(canvas, options)` → `{ update(frame, pose: PoseViewState, opponent: OpponentViewState), resize, info, dispose }`; renderer jak w 1.5 (WebGPU z fallbackiem WebGL2, opcja `forceWebGL`).
- Figura użytkownika: ta sama figura szkieletowa co w 1.5 (wspólny kod), widziana od tyłu, przesuwana o `lateral`/`vertical`.
- Przeciwnik: manekin z prymitywów — głowa, tułów, ramiona (ramię + przedramię), rękawice w wyraźnym kolorze, nogi; stoi w odległości `opponentDistanceM = 1.3` *(start)* naprzeciw figury, w gardzie zależnej od `stance`.
- `OpponentViewState = { stance, punch: { type, hand, phase, progress } | null, hitFlash ∈ [0,1] }` — czyste dane, bez importu z `game-core`.
- Animacja proceduralna z czystej funkcji `opponentPose(view, config)` → pozycje stawów:
  - `TELEGRAPH` — zamach: cofnięcie/obniżenie ręki i skręt tułowia, rękawica uderzająca stopniowo podświetlana (czytelność zapowiedzi),
  - `STRIKE` — tor ręki do głowy figury: prosty — linia prosta; sierp — łuk z boku (strona `side`); podbródkowy — od dołu; overhand — łuk z góry,
  - `RECOVER` — powrót do gardy.
- Trafienie: `hitFlash > 0` podświetla figurę użytkownika na czerwono (intensywność = `hitFlash`).
- Bez cieni, postprocessingu, modeli glTF.

## 8. Aplikacja (`apps/web`)
- Widok „Walka” (`/fight`), link w nawigacji. Bez kalibracji: komunikat „Najpierw kalibracja” i link.
- Biblioteka: `data/fighters/fighters.v1.json` dołączony do buildu (import JSON, bez `fetch`), walidowany `parseFighterLibrary`; błąd → komunikat zamiast walki.
- Przeciwnik: losowany przy starcie sesji z seedem; parametry deweloperskie w URL: `?fighter=<id>&seed=<n>`.
- Przebieg: „Start” → odliczanie 3 s → silnik startuje od `t` bieżącej klatki → „Stop” → podsumowanie (ciosy, trafienia, uniki, skuteczność %, tabela per typ ciosu).
- HUD (po polsku): nazwa i archetyp przeciwnika, liczniki, ostatni wynik („Trafienie!” / „Unik!”), stan pauzy, baner jakości kadru z 1.6.
- Sygnał trafienia: czerwona winieta na ekranie przez `hitFlashMs = 300` *(start)*, intensywność wg `power`; krótki dźwięk uderzenia (Web Audio, bez plików), wyłączalny.
- Pętla: klatka pozy → `DodgeTracker` → mapowanie §6.1 → silnik → HUD (Signals) i renderer (`requestAnimationFrame`, poza change detection).

## 9. Kryteria jakości MVP 2
- Testy jednostkowe `game-core` i kompilatora pokrywają wszystkie reguły §5–§6.
- Symulacja: obrońca idealny (poprawny unik od `telegraphStart`) → 100% `DODGED`; obrońca bierny → 100% `HIT`; ten sam seed → te same zdarzenia.
- Playtest (2.8): ≥ 3 sesje po ≥ 3 min z 3 różnymi archetypami; użytkownik ocenia czytelność zapowiedzi i sprawiedliwość rozstrzygnięć; wnioski i propozycje wartości w `docs/tuning/2.8-playtest.md`.
