# Specyfikacja MVP 1 — wykrywanie uników

Wspólny kontekst dla kroków 0.4–1.6. Wartości liczbowe oznaczone *(start)* są punktem wyjścia i mogą zostać zmienione w kroku 1.4 na podstawie metryk.

## 1. Cel i zakres
Użytkownik stoi przed kamerą PC w pozycji bokserskiej. Aplikacja w czasie rzeczywistym wykrywa:
- `DODGE_LEFT` — unik w lewo (z perspektywy użytkownika),
- `DODGE_RIGHT` — unik w prawo,
- `DUCK` — unik w dół (schylenie),
i pokazuje je na ekranie („ludzik” 3D + wskaźnik). Brak przeciwnika, ciosów, punktacji, rund — to kolejne etapy.

## 2. Warunki użycia (NFR)
- Przeglądarka: aktualny Chrome lub Edge na Windows 11.
- Kamera: 1280×720, 30 FPS, ustawiona frontalnie na wysokości klatki piersiowej, ok. 2–3 m od użytkownika.
- Kadr: minimum od czubka głowy do bioder; barki w pełni widoczne.
- Wydajność (maszyna deweloperska, model `lite`): przetwarzanie ≥ 25 FPS; `pose-core` < 5 ms na klatkę.
- Prywatność: obraz nie opuszcza przeglądarki i nie jest zapisywany; zapisujemy wyłącznie landmarki.

## 3. Układ współrzędnych i konwencje
- Źródło: MediaPipe Pose Landmarker, 33 landmarki (`mediapipe-pose-33`).
  - `lm` — znormalizowane do obrazu: x, y ∈ [0,1] (y w dół), z względne, `visibility`, `presence`.
  - `wlm` — światowe w metrach, początek w środku bioder.
- Obraz z kamery jest **nielustrzany** (tak, jak widzi go kamera). Lewa strona użytkownika jest po **prawej** stronie obrazu → ruch użytkownika w swoje lewo = wzrost `x`. Konwencja musi być pokryta testem jednostkowym; nagrania z podpowiedziami (0.7) weryfikują ją empirycznie.
- Przeliczenie na piksele przed liczeniem odległości: `px = x·w`, `py = y·h` (proporcje obrazu).
- Kluczowe landmarki: nos `0`, uszy `7`, `8`, barki `11` (lewy), `12` (prawy), biodra `23`, `24`.

## 4. Kalibracja (krok 1.1)
- Użytkownik stoi nieruchomo w gardzie przez 2 s (po 3-sekundowym odliczaniu).
- Wymagane: barki i nos z `visibility ≥ 0.6` w ≥ 90% klatek okna.
- Bazowe wartości (mediana z okna):
  - `S0` — szerokość barków w px (odległość 11–12),
  - `H0` — punkt głowy: średnia z nosa i środka uszu (uszy pomijane, jeśli niewidoczne),
  - `M0` — środek barków,
  - `lean0` — pochylenie tułowia z `wlm` (kąt wektora środek bioder → środek barków od pionu w płaszczyźnie czołowej).
- Kontrola bezruchu: odchylenie standardowe `H` w oknie < 0.05·S0 *(start)*.
- Ostrzeżenia odległości: `S0/w > 0.35` → za blisko, `S0/w < 0.10` → za daleko *(start)*.
- **Nagrania:** każde nagranie zaczyna się od 3 s stania nieruchomo w gardzie. Przy odtwarzaniu kalibracja liczona jest z tego fragmentu — format `sbx-pose` v1 nie przechowuje kalibracji.

## 5. Cechy (krok 1.2)
Wszystkie w jednostkach `S0` (niezależne od odległości od kamery):
- `lateral = (H.px − H0.px) / S0` — dodatnie = w lewo użytkownika.
- `vertical = (H.py − H0.py) / S0` — dodatnie = w dół.
- `lean = lean − lean0` w stopniach — dodatnie = pochylenie w lewo użytkownika.
- `shoulderLateral = (M.px − M0.px) / S0` — pomocniczo (odróżnia przesunięcie całego ciała od pochylenia głowy).
- Wygładzanie: filtr One Euro na każdej cesze; parametry *(start)*: `minCutoff = 1.0`, `beta = 0.02`, `dCutoff = 1.0`.
- Klatka bez wymaganych landmarków (`visibility < 0.5`) → brak cech (`null`).

## 6. Detektor (krok 1.3)
Maszyna stanów: `NEUTRAL`, `DODGE_LEFT`, `DODGE_RIGHT`, `DUCK`, `TRACKING_LOST`.
- Wejście w stan uniku: cecha przekracza próg wejścia nieprzerwanie przez `minDurationMs`.
- Powrót do `NEUTRAL`: cecha spada poniżej progu wyjścia (histereza).
- Priorytet: `DUCK` wygrywa z unikiem bocznym, gdy oba progi przekroczone.
- Progi *(start)*:
  - lateral: wejście `|lateral| ≥ 0.35`, wyjście `< 0.20`,
  - vertical: wejście `vertical ≥ 0.30`, wyjście `< 0.15`,
  - `minDurationMs = 60`.
- `TRACKING_LOST`: brak cech przez > 300 ms; w tym stanie brak zdarzeń uników. Powrót cech → `TRACKING_RESTORED` i stan `NEUTRAL`.
- Zdarzenia (z timestampem klatki, w której warunek został spełniony): `DODGE_LEFT`, `DODGE_RIGHT`, `DUCK`, `RETURN_NEUTRAL`, `TRACKING_LOST`, `TRACKING_RESTORED`.

## 7. Ewaluacja (kroki 0.6, 1.4)
- Etykiety z nagrań: `cue` (podpowiedź wyświetlona przez rejestrator) i `mark` (ręczny hotkey).
- Dopasowanie zdarzenia do etykiety (ta sama etykieta, każde zdarzenie dopasowane maksymalnie raz):
  - `cue`: zdarzenie w oknie `[cue.t + 100 ms, cue.t + 1500 ms]`,
  - `mark`: zdarzenie w oknie `mark.t ± 250 ms`.
- Etykieta `NEUTRAL` nie jest dopasowywana; dowolne zdarzenie uniku w scenariuszu `neutral_*` = fałszywy alarm.
- Metryki: precision, recall (per etykieta i łącznie), czas od `cue` do zdarzenia (mediana, p90), fałszywe alarmy na minutę.
- **Cele MVP 1:** recall ≥ 0.90, precision ≥ 0.90 na zestawie testowym; ≤ 1 fałszywy alarm/min w scenariuszach `neutral_*`.

## 8. Scenariusze nagrań testowych (krok 0.7)
Każde nagranie: 3 s stania w gardzie na początku.

| Scenariusz | Czas | Opis |
|---|---|---|
| `neutral_idle` | 60 s | Garda, drobne ruchy, przestępowanie, bez uników |
| `dodges_cued` | 2 × 90 s | Tryb podpowiedzi, losowo L/P/DUCK, ~10 razy każdy |
| `dodges_fast` | 60 s | Podpowiedzi co 1–1,5 s |
| `dodges_marked` | 60 s | Uniki we własnym tempie + hotkey w momencie uniku |
| `edge_frame` | 45 s | Uniki blisko krawędzi kadru, częściowe wyjście z kadru |
| `low_light` | 60 s | Słabsze oświetlenie, podpowiedzi |
| `tracking_loss` | 30 s | Wyjście z kadru i powrót, zasłonięcie kamery |
