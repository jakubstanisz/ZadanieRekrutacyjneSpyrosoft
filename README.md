🇵🇱 **Polski** | 🇬🇧 [English](README_EN.md)

# EV Carbon Charge Optimizer

## Linki do wdrożonej aplikacji

* **Frontend (aplikacja):** [https://ev-carbon-charge-frontend.vercel.app](https://ev-carbon-charge-frontend.vercel.app)
* **Backend (API):** [https://ev-charging-backend-q0hp.onrender.com/api/chargers](https://ev-charging-backend-q0hp.onrender.com/api/chargers) (przykładowy endpoint; wszystkie ścieżki API zaczynają się od `/api/`)

Monorepo aplikacji webowej dla kierowców samochodów elektrycznych (zadanie rekrutacyjne **Codibly IT Academy**).  
Aplikacja umożliwia analizę prognozowanego miksu energetycznego Wielkiej Brytanii, wyznaczanie najczystszego okna ładowania oraz trwałe zarządzanie rezerwacjami ładowarek.

---

## Struktura repozytorium

```text
.
├── Backend/        # Java 25 + Spring Boot 4.2.0 (REST API, JPA, Caffeine, Gradle)
├── Frontend/       # Osobna aplikacja kliencka (React + TypeScript)
└── README.md
```

---

## Architektura i wzorce projektowe

Backend został zaprojektowany w duchu **Clean / Hexagonal Architecture** (Ports & Adapters) z wyraźnym kierunkiem zależności `infrastructure` → `application` → `domain`:

* **`domain/`** — czysta Java (zero zależności od Springa, JPA i bibliotek HTTP). Zawiera modele domenowe (`Booking`, `Charger`, `TimeRange`, `GenerationInterval`, `DailyEnergyMix`, `ChargingWindow`), enum `EnergySource` z klasyfikacją czystych źródeł, wyjątki domenowe, interfejsy portów wyjściowych oraz logikę biznesową.
* **`application/`** — przypadki użycia (porty wejściowe `GetEnergyMixUseCase`, `FindBestChargingWindowUseCase`, `CreateBookingUseCase` itd.), niemutowalne rekordy DTO komend i wyników oraz serwisy aplikacyjne orkiestrujące domenę w granicach transakcji (`@Transactional`).
* **`infrastructure/`** — adaptery wejściowe (kontrolery REST, `GlobalExceptionHandler` z `ProblemDetail`, `UserContextResolver`), adaptery wyjściowe (`CarbonIntensityApiClient`, repozytoria JPA, encje, seeder `ChargerDataSeeder`) oraz konfiguracja (`RestClient`, Caffeine, `Clock`, CORS).

Zastosowane wzorce i zasady SOLID:
* **Strategy** (`CleanEnergyCalculationStrategy` / `AvailableIntervalsMeanStrategy`) — enkapsulacja polityki agregacji danych i obsługi niekompletnych przedziałów.
* **Specification** (`BookingSpecification`: `FutureStartTimeSpecification`, `BookingDurationSpecification`, `NoBookingOverlapSpecification`) — modularne, testowalne reguły walidacji rezerwacji.
* **Factory Method** (`Booking.create(...)` i `Booking.reconstitute(...)`) — wymuszenie niezmienników przy tworzeniu nowej rezerwacji przy jednoczesnym bezproblemowym odtwarzaniu historycznych wpisów z bazy.
* **Repository & Adapter** — porty w `domain/port`, implementacje w `infrastructure/adapter/out`.
* **Open/Closed Principle** — źródło energii (`EnergySource.isClean()`) decyduje o czystości bez modyfikowania algorytmów zliczających.

---

## Kluczowe decyzje projektowe

1. **Polityka niepełnych danych z Carbon Intensity API (`AvailableIntervalsMeanStrategy`)**
   * Doba UTC składa się z **48 interwałów** 30-minutowych (`[00:00Z, 24:00Z)`). Po pobraniu danych z API interwały są deduplikowane i precyzyjnie przypisywane do dób po `interval.from()`.
   * Średnie udziały źródeł i czystej energii (`biomass`, `nuclear`, `hydro`, `wind`, `solar`) obliczane są wyłącznie na podstawie **dostępnych** interwałów (aplikacja nie zwraca błędu 500 przy brakach części slotów).
   * Przy pokryciu `>= 90%` (`>= 44` z 48 slotów) dzień ma status `COMPLETE`, poniżej progu `PARTIAL`, a przy braku slotów `UNAVAILABLE` (z udziałami `0.0`).

2. **Ciągła oś czasu i tie-breaker okna ładowania (`ChargingWindowOptimizer`)**
   * Optymalizator operuje na posortowanej ciągłej osi czasu obejmującej **jutro i pojutrze (UTC)** (`96` oczekiwanych slotów), dzięki czemu okno o długości `1–6` godzin (`2–12` kolejnych 30-minutowych interwałów) może swobodnie przechodzić przez północ.
   * Okno jest brane pod uwagę tylko wtedy, gdy `N * 2` slotów tworzy **ciągły przedział bez luk czasowych** (`prev.to() == next.from()`). Jeśli braki danych uniemożliwiają znalezienie ciągłego okna, serwis zwraca kontrolowany błąd **503 Service Unavailable**.
   * **Tie-breaker:** w przypadku remisu średniej czystej energii wybierane jest **wcześniejsze** okno (ostry warunek `>` podczas przeglądu chronologicznego).

3. **Baza danych Supabase: Session Pooler (port 5432) i schemat `ev_charging`**
   * Połączenie JDBC powinno wskazywać na **Session pooler (port `5432`)**, a nie Transaction pooler (`6543`), ponieważ Hibernate korzysta z *prepared statements* wymagających spójnego stanu sesji.
   * Konfiguracja ustawia `spring.jpa.open-in-view=false`, `spring.jpa.hibernate.ddl-auto=update`, `spring.jpa.properties.hibernate.jdbc.time_zone=UTC` oraz dedykowany schemat `ev_charging`.
   * Na tabeli `bookings` zdefiniowano klucz obcy do `chargers` oraz złożony indeks `(charger_id, start_time, end_time)` przyspieszający zapytania o kolizje.

4. **Współbieżność rezerwacji (`PESSIMISTIC_WRITE`)**
   * Zamiast rozszerzenia `btree_gist` po stronie bazy, `BookingApplicationService.createBooking` pobiera rekord ładowarki z blokadą pesymistyczną (`LockModeType.PESSIMISTIC_WRITE`) w ramach transakcji `@Transactional`, serializując równoległe próby rezerwacji tej samej ładowarki i eliminując *race conditions*.
   * Przedziały są traktowane jako półotwarte `[startTime, endTime)`: nakładanie występuje dla `startA < endB && endA > startB`, więc styk `14:00` i `14:00` jest dozwolony. Czas trwania musi wynosić `1–6` pełnych godzin (`duration % 60 min == 0`), z dowolną minutą rozpoczęcia.

5. **Cache’owanie odpowiedzi zewnętrznego API (Caffeine)**
   * Wywołania `CarbonIntensityApiClient` są cache’owane (`generation-mix`, TTL **15 minut**, max **100** wpisów), co chroni przed *rate limitingiem* i zmniejsza opóźnienia kolejnych zapytań.
   * Klient `RestClient` ma skonfigurowane timeouty (`5s` connect / `5s` read), a błędy sieciowe lub `5xx` przekłada na `ExternalEnergyDataUnavailableException` (HTTP `503`).

6. **Zarządzanie czasem (UTC) i kontekst użytkownika (`X-User-Id`)**
   * Wszystkie daty w bazie i API są przetwarzane w UTC (`Instant`).
   * Identyfikacja użytkownika odbywa się poprzez obowiązkowy nagłówek `X-User-Id` obsługiwany w jednym miejscu (`UserContextResolver`), co ułatwia późniejsze zastąpienie przez Spring Security. Brak lub pusty nagłówek skutkuje `400 Bad Request`.

7. **Ręczne mappery zamiast MapStruct**
   * Mappery (`PersistenceMapper`, `WebResponseMapper`) napisano ręcznie, aby zachować pełną kontrolę nad niezmiennikami Value Objects (`TimeRange`, `Booking.reconstitute`) oraz uniknąć narzutu procesorów adnotacji na Java 25.

### Frontend

8. **React 19 + TypeScript + Vite, stan serwera w TanStack Query**
   * Każde zapytanie do API to osobny hook (`useEnergyMix`, `useChargingWindow`, `useMyBookings`…), dzięki czemu komponenty nie zawierają logiki HTTP. TanStack Query zapewnia cache, ponawianie i stany ładowania/błędu, a po utworzeniu lub anulowaniu rezerwacji unieważnia (`invalidateQueries`) listę rezerwacji i kalendarz wybranej ładowarki, więc UI zawsze pokazuje aktualny stan bazy.
   * Błędy API (`ProblemDetail`) są mapowane w jednym miejscu (`apiClient.ts` → `ApiError`) na zrozumiałe polskie komunikaty, np. kolizja `409` w formularzu rezerwacji.
9. **Design system „Grid Forecast” na tokenach CSS**
   * Kolory zdefiniowane jako zmienne CSS w `index.css` i zmapowane w Tailwind, więc tryb jasny i ciemny to podmiana tokenów, a nie duplikowanie klas. Kontrasty sprawdzone pod WCAG AA w obu motywach.
   * Typografia: Bricolage Grotesque (nagłówki i liczby), Instrument Sans (interfejs), JetBrains Mono (godziny, %, kW) — fonty hostowane lokalnie przez `@fontsource`.
10. **Dostępność i animacje**
    * Semantyczne regiony (`section` + `aria-labelledby`), widoczny `:focus-visible`, `radiogroup` dla wyboru ładowarki, zakładki z obsługą strzałek, tabela danych `sr-only` pod wykresem.
    * Animacje (framer-motion, konfetti) respektują `prefers-reduced-motion`.

---

## Uruchomienie lokalne

### Wymagania
* **Java 25** (backend)
* **Node.js 20+** i npm (frontend)
* Baza PostgreSQL (np. Supabase — **Session pooler**, port `5432`)

### 1. Przygotowanie schematu w Supabase
Przed pierwszym uruchomieniem utwórz dedykowany schemat w bazie PostgreSQL (np. w Supabase SQL Editor):

```sql
CREATE SCHEMA IF NOT EXISTS ev_charging;
```

### 2. Zmienne środowiskowe
Ustaw adres połączenia z bazą danych (Session pooler, port `5432`):

```bash
export SUPABASE_DB_URL="jdbc:postgresql://<HOST>.pooler.supabase.com:5432/postgres?user=<USER>&password=<PASSWORD>&sslmode=require"
# Opcjonalnie (domyślnie: http://localhost:5173,http://localhost:3000)
export CORS_ALLOWED_ORIGINS="http://localhost:5173,http://localhost:3000"
```

### 3. Start aplikacji i testy
```bash
cd Backend

# Uruchomienie testów (korzystają z wbudowanego H2 w trybie PostgreSQL - nie wymagają połączenia z Supabase)
./gradlew test

# Uruchomienie serwera backendowego (domyślnie port 8080)
./gradlew bootRun
```

Przy pierwszym starcie na pustej bazie [`ChargerDataSeeder`](Backend/src/main/java/com/jakubstaniszewski/evcharging/backend/infrastructure/adapter/out/persistence/seed/ChargerDataSeeder.java) automatycznie utworzy **4 przykładowe ładowarki** (`Hub-Alpha 150kW`, `Hub-Beta 22kW`, `Hub-Gamma 350kW`, `Hub-Delta 50kW`).

### 4. Frontend
```bash
cd Frontend
npm install

# Adres backendu i identyfikator użytkownika demo (wzór w .env.example)
cp .env.example .env    # domyślnie VITE_API_BASE_URL=http://localhost:8080

npm run dev     # aplikacja pod http://localhost:5173
npm test        # testy (Vitest + Testing Library)
npm run lint    # ESLint
npm run build   # kontrola typów (tsc) i build produkcyjny
```

---

## Dokumentacja REST API

Wszystkie błędy zwracane są w standardzie **RFC 9457 (`ProblemDetail`)**:
* `400 Bad Request` — naruszenie walidacji (`@Valid`, niepoprawny zakres dat/godzin, brak nagłówka `X-User-Id`)
* `403 Forbidden` — próba anulowania cudzej rezerwacji
* `404 Not Found` — brak ładowarki lub rezerwacji
* `409 Conflict` — nakładający się termin rezerwacji na wybranej ładowarce
* `503 Service Unavailable` — niedostępność zewnętrznego API Carbon Intensity lub brak ciągłych danych prognozy

### 1. Miks energetyczny Wielkiej Brytanii
`GET /api/energy-mix?days=3` (`days` opcjonalnie `1–3`, domyślnie `3`)

```json
{
  "days": [
    {
      "date": "2026-12-01",
      "averageFuelShares": {
        "biomass": 5.2,
        "nuclear": 14.8,
        "hydro": 1.6,
        "wind": 38.4,
        "solar": 4.1,
        "gas": 26.5,
        "coal": 0.0,
        "imports": 8.4,
        "other": 1.0
      },
      "cleanEnergyPercentage": 64.1,
      "availableIntervals": 48,
      "expectedIntervals": 48,
      "completenessStatus": "COMPLETE"
    }
  ],
  "cleanestDate": "2026-12-01"
}
```

### 2. Najlepsze okno ładowania
`GET /api/charging-window?hours=3` (`hours` wymagane `1–6`)

```json
{
  "startTime": "2026-12-02T23:00:00Z",
  "endTime": "2026-12-03T02:00:00Z",
  "cleanEnergyPercentage": 78.45,
  "partialData": false
}
```

### 2a. Najlepsze okno ładowania przed odjazdem (Smart Departure)
`GET /api/charging-window/smart?hours=3&deadline=2026-12-01T07:00:00Z`

* `hours` — wymagany czas ładowania, `1–6`,
* `deadline` — najpóźniejszy koniec okna (ISO-8601, UTC), zwykle godzina odjazdu kierowcy.

Okno jest szukane od najbliższego pełnego slotu 30-minutowego do `deadline` (deadline zaokrąglany w dół do granicy slotu) tym samym optymalizatorem co `/api/charging-window`. Odpowiedź ma ten sam kształt co w punkcie 2. Błędy: `400` (deadline w przeszłości, za blisko dla żądanego czasu ładowania albo dalej niż 48 h), `503` (brak ciągłych danych prognozy).

### 3. Lista ładowarek
`GET /api/chargers`

```json
[
  {
    "id": "11111111-1111-1111-1111-111111111101",
    "name": "Hub-Alpha 150kW",
    "location": "London Paddington Green Hub, Bay 1",
    "connectorType": "CCS2",
    "powerKw": 150
  }
]
```

### 4. Zajęte sloty ładowarki (dla kalendarza na froncie)
`GET /api/chargers/{id}/bookings`

Zwraca zanonimizowane przedziały czasowe (bez `userId`):

```json
[
  {
    "startTime": "2026-12-01T12:00:00Z",
    "endTime": "2026-12-01T14:00:00Z"
  }
]
```

### 5. Utworzenie rezerwacji
`POST /api/bookings`  
Nagłówek: `X-User-Id: driver-1`

```json
// Request
{
  "chargerId": "11111111-1111-1111-1111-111111111101",
  "startTime": "2026-12-01T14:15:00Z",
  "endTime": "2026-12-01T16:15:00Z"
}
```

```json
// Response: 201 Created
{
  "id": "c7b8a910-4f2d-4f6b-a3e1-92d4f019a211",
  "chargerId": "11111111-1111-1111-1111-111111111101",
  "chargerName": "Hub-Alpha 150kW",
  "chargerLocation": "London Paddington Green Hub, Bay 1",
  "userId": "driver-1",
  "startTime": "2026-12-01T14:15:00Z",
  "endTime": "2026-12-01T16:15:00Z",
  "durationHours": 2,
  "createdAt": "2026-11-26T18:50:00Z"
}
```

### 6. Lista rezerwacji użytkownika
`GET /api/bookings`  
Nagłówek: `X-User-Id: driver-1` → `200 OK` (lista obiektów `BookingResponse`).

### 7. Anulowanie rezerwacji
`DELETE /api/bookings/{id}`  
Nagłówek: `X-User-Id: driver-1` → `204 No Content`.

---

## Dodatki (poza wymaganiami)

* **Smart Departure & Eco-Savings** — planowanie ładowania pod godzinę wyjazdu i trasę, z szacunkiem zaoszczędzonego CO₂ i złotówek (opis niżej) oraz endpoint `GET /api/charging-window/smart`.
* **Eksport rezerwacji do CSV** — zgodny z polskim Excelem (BOM, separator `;`) i zabezpieczony przed CSV injection (opis niżej).
* **Tryb jasny i ciemny** — zapamiętywany w `localStorage`, domyślnie zgodny z ustawieniem systemu, bez „mignięcia” przy ładowaniu strony.
* **Responsywny layout** — od 390 px (telefon) do szerokich ekranów.
* **Dostępność (WCAG AA)** — kontrasty w obu motywach, pełna obsługa klawiaturą, etykiety formularzy, alternatywa tekstowa wykresu, `prefers-reduced-motion`.
* **Własne zestawienia miksu** — wykres udziału czystej energii dla 3 dni, rozbicie na źródła per dzień, oznaczenie najczystszego dnia i niepełnych danych.
* **Oś zajętości ładowarki** — wizualny kalendarz 24 h z zajętymi slotami wybranej ładowarki.
* **„Zarezerwuj to okno”** — jedno kliknięcie przenosi rekomendowane okno do formularza rezerwacji.
* **Mikrointerakcje** — płynne animacje kart i wyników (framer-motion), konfetti po udanej rezerwacji, powiadomienia toast.
* **Branding** — własny favicon, tytuł strony i meta tagi Open Graph.

---

## Autorskie funkcje (Product Thinking)

### Smart Departure & Eco-Savings

**Co robi.** Zamiast pytać kierowcę „na ile godzin chcesz ładować?”, aplikacja pyta o to, co naprawdę wie: *o której wyjeżdżam, ile kilometrów mam do przejechania, ile pali moje auto i jaką mocą ładuję*. Na tej podstawie kalkulator:

1. wylicza zapotrzebowanie na energię: `kWh = dystans × zużycie / 100`,
2. przelicza je na czas ładowania: `godziny = ⌈kWh / moc ładowarki⌉` (zaokrąglenie w górę do pełnych godzin, limit 1–6 h zgodny z regułami rezerwacji; przy większej potrzebie użytkownik dostaje jasny komunikat, co zmienić),
3. wywołuje `GET /api/charging-window/smart`, które znajduje **najczystsze okno kończące się najpóźniej o godzinie odjazdu**,
4. jednym kliknięciem przenosi okno do formularza rezerwacji.

Przykład: 150 km × 15 kWh/100 km = 22,5 kWh; przy ładowarce 11 kW to 3 h ładowania. Wynik pokazuje m.in. okno `03:00 → 06:00` dla odjazdu o 07:00.

**Panel „Twoje korzyści ekologiczne”.** Abstrakcyjny wynik („okno ma 74% czystej energii”) zamieniamy na dwie liczby, które każdy rozumie: **ile kilogramów CO₂ mniej** i **ile złotych taniej**. Szacunek jest skalowany udziałem czystej energii w wybranym oknie, więc czystsze okno daje wyższą wartość:

* CO₂: `kWh × (400 − 50) g × udział czystej energii`, gdzie 400 g/kWh to przybliżona średnia sieci UK, a 50 g/kWh to czyste źródła,
* koszt: `kWh × (1,50 − 0,80) zł × udział czystej energii`, przy założonej taryfie dynamicznej (szczyt 1,50 zł/kWh, czysta energia 0,80 zł/kWh).

To **szacunek, nie pomiar**: założenia są jawnie wypisane pod liczbami w interfejsie i jako nazwane stałe w `Frontend/src/utils/smartDeparture.ts`. Wartości zmienia się w jednym miejscu.

**Uzasadnienie biznesowe.** Dashboard z wykresami miksu energetycznego odpowiada na pytanie „co się dzieje w sieci?”, ale kierowca pyta o coś innego: „co mam zrobić dziś wieczorem?”. Ta funkcja domyka lukę między danymi a decyzją:

* **Z danych do działania.** Użytkownik nie musi interpretować procentów ani zgadywać czasu ładowania. Podaje swój plan dnia, a dostaje gotową rekomendację i rezerwację.
* **Namacalna wartość.** 75% czystej energii to dla większości ludzi abstrakcja. „5,8 kg CO₂ mniej i 11,69 zł taniej” to powód, żeby przesunąć ładowanie o kilka godzin. Tłumaczenie metryk na korzyści jest tym, co zamienia raport w narzędzie.
* **Uczciwość wobec użytkownika.** Liczby są oznaczone jako szacunek, a ich założenia są widoczne. Nie obiecujemy dokładności, której nie mamy, a zaufanie do produktu rośnie.
* **Przykład myślenia produktowego.** Funkcja łączy analizę danych (prognoza miksu energetycznego), logikę domenową (optymalizator okna z ograniczeniem deadline) i realne życie kierowcy (godzina wyjazdu, trasa, auto) w jednym, spójnym przepływie. Backend dostał niewielkie, dobrze przetestowane rozszerzenie (ten sam optymalizator, nowy port wejściowy), a cała reszta pomysłu żyje w warstwie prezentacji.

### Eksport rezerwacji do CSV

**Co robi.** W sekcji „Moje rezerwacje” przycisk **Eksportuj do CSV** pobiera wszystkie aktywne rezerwacje użytkownika jako plik `rezerwacje-RRRR-MM-DD.csv` rozdzielany **średnikiem** (domyślny separator listy w polskim Excelu, zdefiniowany jako stała `DELIMITER`), z kolumnami: `ID Rezerwacji`, `Ładowarka`, `Lokalizacja`, `Data i godzina startu`, `Data i godzina zakończenia`, `Czas trwania (h)`. Plik powstaje w całości w przeglądarce (`Blob` + `URL.createObjectURL`), bez dodatkowego obciążenia backendu. Gdy lista jest pusta, przycisk jest nieaktywny.

**Detale techniczne** (`Frontend/src/utils/csvUtils.ts`):
* plik zaczyna się od znaku **BOM (`\uFEFF`)**, dzięki czemu MS Excel poprawnie odczytuje UTF-8 i polskie znaki (ą, ę, ł, ż…),
* wartości są escapowane zgodnie z RFC 4180: pola ze średnikiem, przecinkiem, cudzysłowem lub znakiem nowej linii trafiają w cudzysłowy, a wewnętrzne cudzysłowy są podwajane,
* ochrona przed **CSV injection**: wartości zaczynające się od `=`, `+`, `-` lub `@` dostają prefiks `'`, więc arkusz nie wykona ich jako formuły,
* daty w czasie lokalnym w formacie `dd.MM.yyyy HH:mm` (`date-fns`), końce linii `CRLF`.

**Uzasadnienie biznesowe.** W kontekście B2B, np. firmy zarządzającej flotą aut elektrycznych, rezerwacje to nie tylko terminy, ale też dane do rozliczeń. Eksport do CSV ułatwia kierowcom flotowym i działom administracji integrację danych z systemami księgowymi oraz raportowanie kosztów i zużycia w arkuszach kalkulacyjnych (Excel, Arkusze Google) bez ręcznego przepisywania. Kodowanie z BOM zapewnia zgodność z MS Excel „od pierwszego kliknięcia”, a escapowanie i ochrona przed formułami sprawiają, że plik można bezpiecznie przekazać dalej. To mała funkcja, która zamienia dashboard w narzędzie wpięte w codzienne procesy firmy.

## Zakres testów i uzasadnienie

Strategia testów jest taka sama dla obu aplikacji: testujemy najpierw reguły biznesowe i miejsca, w których błąd byłby niewidoczny gołym okiem (obliczenia, granice czasu, kolizje, mapowanie błędów), a dopiero potem warstwę prezentacji. Nie testujemy trywialnych getterów/setterów ani wyglądu (snapshotów).

### Backend (49 testów, JUnit 5 + Mockito + Spring test slices)

Testy backendu koncentrują się na krytycznych regułach biznesowych, warunkach brzegowych oraz kontraktach integracyjnych (zamiast testowania trywialnych getterów/setterów):

1. **Testy jednostkowe domeny (bez Springa, milisekundowe wykonanie):**
   * `TimeRangeTest` — styk przedziałów na granicy (`14:00` i `14:00` nie kolidują), częściowe nakładanie, pełne zawieranie, walidacja pełnych godzin przy dowolnej minucie startu.
   * `BookingTest` — fabryka domenowa i specyfikacje (przeszłość, czas trwania poza `1–6h`, kolizja, weryfikacja własności przy anulowaniu).
   * `AvailableIntervalsMeanStrategyTest` — suma czystych źródeł, granica progu kompletności `90%` (`44/48` vs `43/48`), przypadek `0` slotów (`UNAVAILABLE`).
   * `ChargingWindowOptimizerTest` — przejście przez północ UTC, remis (wybór wcześniejszego okna), obsługa luk czasowych pomiędzy interwałami.
2. **Testy warstwy aplikacji (Mockito + stały `Clock`):**
   * `BookingApplicationServiceTest` i `EnergyMixServiceTest` — weryfikacja orkiestracji (blokada pesymistyczna, brak zapisu przy konflikcie/walidacji, filtrowanie granicy dób UTC `23:30–00:00`).
   * `ChargingWindowServiceTest` — Smart Departure: okno zawsze kończy się przed odjazdem (także przez północ), czystsze sloty po terminie są ignorowane, zaokrąglanie do slotów 30-min, walidacja terminu (przeszłość, za blisko, > 48 h) i `503` przy braku danych.
3. **Testy integracyjne i warstwowe:**
   * `CarbonIntensityApiClientTest` (`@RestClientTest` + `MockRestServiceServer`) — deserializacja formatu `yyyy-MM-dd'T'HH:mm'Z'`, pusta odpowiedź, błąd `5xx` oraz timeout (`SocketTimeoutException` → `ExternalEnergyDataUnavailableException`).
   * `BookingControllerWebMvcTest` (`@WebMvcTest`) — walidacja `@Valid`, brak `X-User-Id` (`400`), konflikt (`409`), brak uprawnień (`403`), niedostępność API (`503`), kontrakt `GET /api/charging-window/smart`, `404` (zamiast `500`) dla nieistniejących ścieżek i format `ProblemDetail`.
   * `BookingPersistenceAdapterTest` (`@DataJpaTest` na H2 w trybie `PostgreSQL`) — weryfikacja zapytania JPQL o nakładanie przedziałów, niezależność różnych ładowarek i sortowanie wyników.

### Frontend (25 testów, Vitest + React Testing Library, `npm test`)

Testy frontendu sprawdzają zachowanie widoczne dla użytkownika (role, etykiety, teksty), a warstwa HTTP jest mockowana na poziomie modułów `api/*`, więc testy nie zależą od backendu ani sieci:

1. **Czysta logika (największe ryzyko cichego błędu):**
   * `smartDeparture.test.ts` — kWh z dystansu i zużycia, zaokrąglanie czasu ładowania w górę, wybór „dziś/jutro” dla godziny odjazdu, oszczędności skalowane udziałem czystej energii.
   * `csvUtils.test.ts` — BOM, separator `;`, escapowanie (`;`, `,`, `"`), ochrona przed CSV injection, format dat.
2. **Kluczowe przepływy w komponentach:**
   * `CreateBookingForm.test.tsx` — blokada rezerwacji w przeszłości bez wywołania API, poprawny payload (`koniec = start + czas trwania`), zrozumiały komunikat przy kolizji `409`.
   * `ChargingWindowOptimizer.test.tsx` — wynik (start, koniec, % czystej energii), ponowne zapytanie po zmianie czasu ładowania, przekazanie okna do rezerwacji, tryb Smart Departure (3 h dla 150 km / 15 kWh / 11 kW, blokada powyżej 6 h).
   * `MyBookingsList.test.tsx` — anulowanie wybranej rezerwacji, eksport CSV nieaktywny przy pustej liście.
   * `EnergyMixSection.test.tsx` — trzy dni, wyróżnienie najczystszego dnia, oznaczenie niepełnych danych, czytelny błąd z ponowieniem przy niedostępnym API.
