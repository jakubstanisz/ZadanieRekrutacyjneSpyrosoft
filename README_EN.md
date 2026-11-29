🇵🇱 [Polski](README.md) | 🇬🇧 **English**

# EV Carbon Charge Optimizer

## Links to the deployed application

* **Frontend (application):** [https://ev-carbon-charge-frontend.vercel.app](https://ev-carbon-charge-frontend.vercel.app)
* **Backend (API):** [https://ev-charging-backend-q0hp.onrender.com/api/chargers](https://ev-charging-backend-q0hp.onrender.com/api/chargers) (sample endpoint; all API paths start with `/api/`)

A monorepo web application for electric vehicle drivers (recruitment task for **Codibly IT Academy**).  
The application lets users analyse the forecast Great Britain energy mix, find the cleanest charging window, and manage persistent charger reservations. The user interface is in Polish.

---

## Repository structure

```text
.
├── Backend/        # Java 25 + Spring Boot 4.2.0 (REST API, JPA, Caffeine, Gradle)
├── Frontend/       # Standalone client application (React + TypeScript)
└── README.md
```

---

## Architecture and design patterns

The backend follows **Clean / Hexagonal Architecture** (Ports & Adapters) with a strict dependency direction of `infrastructure` → `application` → `domain`:

* **`domain/`** — pure Java (zero dependencies on Spring, JPA or HTTP libraries). Contains the domain models (`Booking`, `Charger`, `TimeRange`, `GenerationInterval`, `DailyEnergyMix`, `ChargingWindow`), the `EnergySource` enum with the clean-source classification, domain exceptions, outbound port interfaces and the business logic.
* **`application/`** — Use Cases (inbound ports such as `GetEnergyMixUseCase`, `FindBestChargingWindowUseCase`, `CreateBookingUseCase`, etc.), immutable command and result DTO records, and application services that orchestrate the domain within transaction boundaries (`@Transactional`).
* **`infrastructure/`** — inbound adapters (REST controllers, `GlobalExceptionHandler` with `ProblemDetail`, `UserContextResolver`), outbound adapters (`CarbonIntensityApiClient`, JPA repositories, entities, the `ChargerDataSeeder` seeder) and configuration (`RestClient`, Caffeine, `Clock`, CORS).

Applied patterns and SOLID principles:
* **Strategy** (`CleanEnergyCalculationStrategy` / `AvailableIntervalsMeanStrategy`) — encapsulates the data aggregation policy and the handling of incomplete intervals.
* **Specification** (`BookingSpecification`: `FutureStartTimeSpecification`, `BookingDurationSpecification`, `NoBookingOverlapSpecification`) — modular, testable booking validation rules.
* **Factory Method** (`Booking.create(...)` and `Booking.reconstitute(...)`) — enforces invariants when creating a new booking while still allowing historical records to be rebuilt from the database without friction.
* **Repository & Adapter** — ports in `domain/port`, implementations in `infrastructure/adapter/out`.
* **Open/Closed Principle** — the energy source (`EnergySource.isClean()`) decides whether it is clean, without modifying the aggregation algorithms.

---

## Key design decisions

1. **Incomplete data policy for the Carbon Intensity API (`AvailableIntervalsMeanStrategy`)**
   * A UTC day consists of **48 half-hour intervals** (`[00:00Z, 24:00Z)`). After fetching data from the API, intervals are deduplicated and assigned to days precisely by `interval.from()`.
   * Average source shares and the clean energy share (`biomass`, `nuclear`, `hydro`, `wind`, `solar`) are calculated only from the **available** intervals (the application does not return a 500 error when some slots are missing).
   * With coverage `>= 90%` (`>= 44` of 48 slots) a day is `COMPLETE`, below that threshold `PARTIAL`, and with no slots at all `UNAVAILABLE` (with shares of `0.0`).

2. **Continuous timeline and tie-breaker for the charging window (`ChargingWindowOptimizer`)**
   * The optimizer works on a sorted, continuous timeline covering **tomorrow and the day after tomorrow (UTC)** (`96` expected slots), so a window of `1–6` hours (`2–12` consecutive 30-minute intervals) can freely cross midnight.
   * A window is considered only if its `N * 2` slots form a **contiguous range without time gaps** (`prev.to() == next.from()`). If missing data makes it impossible to find a contiguous window, the service returns a controlled **503 Service Unavailable** error.
   * **Tie-breaker:** when the average clean energy share is tied, the **earlier** window is chosen (strict `>` comparison during a chronological scan).

3. **Supabase database: Session Pooler (port 5432) and the `ev_charging` schema**
   * The JDBC connection should point to the **Session pooler (port `5432`)**, not the Transaction pooler (`6543`), because Hibernate relies on *prepared statements* that require consistent session state.
   * The configuration sets `spring.jpa.open-in-view=false`, `spring.jpa.hibernate.ddl-auto=update`, `spring.jpa.properties.hibernate.jdbc.time_zone=UTC` and a dedicated `ev_charging` schema.
   * The `bookings` table has a foreign key to `chargers` and a composite index `(charger_id, start_time, end_time)` that speeds up collision queries.

4. **Booking concurrency (`PESSIMISTIC_WRITE`)**
   * Instead of using the `btree_gist` extension on the database side, `BookingApplicationService.createBooking` loads the charger row with a pessimistic lock (`LockModeType.PESSIMISTIC_WRITE`) inside a `@Transactional` transaction. This serializes concurrent attempts to book the same charger and eliminates *race conditions*.
   * Ranges are treated as half-open `[startTime, endTime)`: an overlap occurs when `startA < endB && endA > startB`, so back-to-back bookings (`14:00` and `14:00`) are allowed. The duration must be `1–6` whole hours (`duration % 60 min == 0`), with any start minute.

5. **Caching of external API responses (Caffeine)**
   * `CarbonIntensityApiClient` calls are cached (`generation-mix`, TTL **15 minutes**, max **100** entries), which protects against *rate limiting* and reduces latency of subsequent requests.
   * The `RestClient` has timeouts configured (`5s` connect / `5s` read), and network errors or `5xx` responses are translated into `ExternalEnergyDataUnavailableException` (HTTP `503`).

6. **Time handling (UTC) and user context (`X-User-Id`)**
   * All dates in the database and API are processed in UTC (`Instant`).
   * The user is identified by a mandatory `X-User-Id` header handled in a single place (`UserContextResolver`), which makes it easy to replace with Spring Security later. A missing or empty header results in `400 Bad Request`.

7. **Hand-written mappers instead of MapStruct**
   * The mappers (`PersistenceMapper`, `WebResponseMapper`) are written by hand to retain full control over the invariants of value objects (`TimeRange`, `Booking.reconstitute`) and to avoid the overhead of annotation processors on Java 25.

### Frontend

8. **React 19 + TypeScript + Vite, server state in TanStack Query**
   * Every API request is a separate hook (`useEnergyMix`, `useChargingWindow`, `useMyBookings`…), so components contain no HTTP logic. TanStack Query provides caching, retries and loading/error states, and after a booking is created or cancelled it invalidates (`invalidateQueries`) the bookings list and the selected charger's calendar, so the UI always shows the current database state.
   * API errors (`ProblemDetail`) are mapped in a single place (`apiClient.ts` → `ApiError`) to user-friendly Polish messages, e.g. a `409` collision in the booking form.
9. **"Grid Forecast" design system built on CSS tokens**
   * Colours are defined as CSS variables in `index.css` and mapped in Tailwind, so light and dark mode is a swap of tokens rather than duplicated classes. Contrast ratios were verified against WCAG AA in both themes.
   * Typography: Bricolage Grotesque (headings and numbers), Instrument Sans (interface), JetBrains Mono (times, %, kW) — fonts are self-hosted via `@fontsource`.
10. **Accessibility and animation**
    * Semantic regions (`section` + `aria-labelledby`), visible `:focus-visible`, a `radiogroup` for charger selection, tabs with arrow-key support, and an `sr-only` data table beneath the chart.
    * Animations (framer-motion, confetti) respect `prefers-reduced-motion`.

---

## Running locally

### Requirements
* **Java 25** (backend)
* **Node.js 20+** and npm (frontend)
* A PostgreSQL database (e.g. Supabase — **Session pooler**, port `5432`)

### 1. Preparing the schema in Supabase
Before the first run, create a dedicated schema in the PostgreSQL database (e.g. in the Supabase SQL Editor):

```sql
CREATE SCHEMA IF NOT EXISTS ev_charging;
```

### 2. Environment variables
Set the database connection URL (Session pooler, port `5432`):

```bash
export SUPABASE_DB_URL="jdbc:postgresql://<HOST>.pooler.supabase.com:5432/postgres?user=<USER>&password=<PASSWORD>&sslmode=require"
# Optional (default: http://localhost:5173,http://localhost:3000)
export CORS_ALLOWED_ORIGINS="http://localhost:5173,http://localhost:3000"
```

### 3. Starting the application and running tests
```bash
cd Backend

# Run the tests (they use an embedded H2 in PostgreSQL mode - no Supabase connection required)
./gradlew test

# Start the backend server (port 8080 by default)
./gradlew bootRun
```

On the first start with an empty database, [`ChargerDataSeeder`](Backend/src/main/java/com/jakubstaniszewski/evcharging/backend/infrastructure/adapter/out/persistence/seed/ChargerDataSeeder.java) automatically creates **4 sample chargers** (`Hub-Alpha 150kW`, `Hub-Beta 22kW`, `Hub-Gamma 350kW`, `Hub-Delta 50kW`).

### 4. Frontend
```bash
cd Frontend
npm install

# Backend URL and demo user identifier (template in .env.example)
cp .env.example .env    # default VITE_API_BASE_URL=http://localhost:8080

npm run dev     # application at http://localhost:5173
npm test        # tests (Vitest + Testing Library)
npm run lint    # ESLint
npm run build   # type checking (tsc) and production build
```

---

## REST API documentation

All errors are returned in the **RFC 9457 (`ProblemDetail`)** format:
* `400 Bad Request` — validation failure (`@Valid`, invalid date/hour range, missing `X-User-Id` header)
* `403 Forbidden` — attempt to cancel another user's booking
* `404 Not Found` — charger or booking not found
* `409 Conflict` — overlapping booking time on the selected charger
* `503 Service Unavailable` — the external Carbon Intensity API is unavailable, or the forecast has no contiguous data

### 1. Great Britain energy mix
`GET /api/energy-mix?days=3` (`days` optional `1–3`, default `3`)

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

### 2. Best charging window
`GET /api/charging-window?hours=3` (`hours` required, `1–6`)

```json
{
  "startTime": "2026-12-02T23:00:00Z",
  "endTime": "2026-12-03T02:00:00Z",
  "cleanEnergyPercentage": 78.45,
  "partialData": false
}
```

### 2a. Best charging window before departure (Smart Departure)
`GET /api/charging-window/smart?hours=3&deadline=2026-12-01T07:00:00Z`

* `hours` — required charging time, `1–6`,
* `deadline` — the latest end of the window (ISO-8601, UTC), usually the driver's departure time.

The window is searched from the nearest full 30-minute slot up to `deadline` (the deadline is rounded down to a slot boundary) using the same optimizer as `/api/charging-window`. The response has the same shape as in item 2. Errors: `400` (deadline in the past, too soon for the requested charging time, or more than 48 h away), `503` (no contiguous forecast data).

### 3. List of chargers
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

### 4. Charger's booked slots (for the frontend calendar)
`GET /api/chargers/{id}/bookings`

Returns anonymised time ranges (without `userId`):

```json
[
  {
    "startTime": "2026-12-01T12:00:00Z",
    "endTime": "2026-12-01T14:00:00Z"
  }
]
```

### 5. Creating a booking
`POST /api/bookings`  
Header: `X-User-Id: driver-1`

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

### 6. User's bookings list
`GET /api/bookings`  
Header: `X-User-Id: driver-1` → `200 OK` (a list of `BookingResponse` objects).

### 7. Cancelling a booking
`DELETE /api/bookings/{id}`  
Header: `X-User-Id: driver-1` → `204 No Content`.

---

## Extras (beyond the requirements)

* **Smart Departure & Eco-Savings** — planning a charge around the departure time and the trip, with an estimate of CO₂ and money saved (described below) and the `GET /api/charging-window/smart` endpoint.
* **Booking export to CSV** — compatible with Polish-locale Excel (BOM, `;` separator) and protected against CSV injection (described below).
* **Light and dark mode** — remembered in `localStorage`, defaults to the system setting, with no flash on page load.
* **Responsive layout** — from 390 px (phone) up to wide screens.
* **Accessibility (WCAG AA)** — contrast in both themes, full keyboard support, form labels, a text alternative for the chart, `prefers-reduced-motion`.
* **Custom energy mix breakdowns** — a 3-day clean energy chart, a per-day breakdown by source, and marking of the cleanest day and of incomplete data.
* **Charger occupancy timeline** — a visual 24 h calendar with the booked slots of the selected charger.
* **"Book this window"** — one click moves the recommended window into the booking form.
* **Micro-interactions** — smooth card and result animations (framer-motion), confetti after a successful booking, toast notifications.
* **Branding** — a custom favicon, page title and Open Graph meta tags.

---

## Original features (Product Thinking)

### Smart Departure & Eco-Savings

**What it does.** Instead of asking the driver "how many hours do you want to charge?", the application asks for what they actually know: *when I leave, how many kilometres I have to drive, how much my car consumes, and at what power I charge*. Based on that, the calculator:

1. computes the energy demand: `kWh = distance × consumption / 100`,
2. converts it to charging time: `hours = ⌈kWh / charger power⌉` (rounded up to whole hours, with a 1–6 h limit consistent with the booking rules; if more is needed, the user gets a clear message about what to change),
3. calls `GET /api/charging-window/smart`, which finds the **cleanest window ending no later than the departure time**,
4. moves the window into the booking form with a single click.

Example: 150 km × 15 kWh/100 km = 22.5 kWh; with an 11 kW charger that is 3 h of charging. The result shows, for instance, a `03:00 → 06:00` window for a 07:00 departure.

**The "Your ecological benefits" panel.** An abstract result ("the window has 74% clean energy") is turned into two numbers everyone understands: **how many kilograms of CO₂ less** and **how many zlotys cheaper**. The estimate is scaled by the clean energy share in the selected window, so a cleaner window yields a higher value:

* CO₂: `kWh × (400 − 50) g × clean energy share`, where 400 g/kWh is the approximate UK grid average and 50 g/kWh is for clean sources,
* cost: `kWh × (1.50 − 0.80) PLN × clean energy share`, assuming a dynamic tariff (peak 1.50 PLN/kWh, clean energy 0.80 PLN/kWh).

This is an **estimate, not a measurement**: the assumptions are explicitly listed under the numbers in the interface and defined as named constants in `Frontend/src/utils/smartDeparture.ts`. The values can be changed in one place.

**Business rationale.** A dashboard with energy mix charts answers the question "what is happening on the grid?", but the driver is asking something else: "what should I do tonight?". This feature closes the gap between data and decision:

* **From data to action.** The user does not have to interpret percentages or guess the charging time. They provide their daily plan and get a ready-made recommendation and booking.
* **Tangible value.** "75% clean energy" is an abstraction for most people. "5.8 kg less CO₂ and 11.69 PLN cheaper" is a reason to shift charging by a few hours. Translating metrics into benefits is what turns a report into a tool.
* **Honesty towards the user.** The numbers are labelled as an estimate and their assumptions are visible. We do not promise accuracy we do not have, and trust in the product grows.
* **An example of product thinking.** The feature combines data analysis (the energy mix forecast), domain logic (a window optimizer with a deadline constraint) and the driver's real life (departure time, trip, car) in one coherent flow. The backend received a small, well-tested extension (the same optimizer, a new inbound port), while the rest of the idea lives in the presentation layer.

### Booking export to CSV

**What it does.** In the "My bookings" section, the **Export to CSV** button (Polish UI label: "Eksportuj do CSV") downloads all of the user's active bookings as a `rezerwacje-YYYY-MM-DD.csv` file, **semicolon**-separated (the default list separator in Polish-locale Excel, defined as the `DELIMITER` constant), with the columns: `ID Rezerwacji` (booking ID), `Ładowarka` (charger), `Lokalizacja` (location), `Data i godzina startu` (start date and time), `Data i godzina zakończenia` (end date and time), `Czas trwania (h)` (duration in hours). The file is built entirely in the browser (`Blob` + `URL.createObjectURL`), with no additional load on the backend. When the list is empty, the button is disabled.

**Technical details** (`Frontend/src/utils/csvUtils.ts`):
* the file starts with a **BOM (`﻿`)** character, so MS Excel correctly reads UTF-8 and Polish characters (ą, ę, ł, ż…),
* values are escaped according to RFC 4180: fields containing a semicolon, comma, double quote or newline are wrapped in quotes, and inner quotes are doubled,
* protection against **CSV injection**: values starting with `=`, `+`, `-` or `@` get a `'` prefix, so a spreadsheet will not execute them as formulas,
* dates in local time in the `dd.MM.yyyy HH:mm` format (`date-fns`), `CRLF` line endings.

**Business rationale.** In a B2B context, e.g. a company managing a fleet of electric cars, bookings are not just time slots but also data for settlements. CSV export makes it easier for fleet drivers and administration departments to integrate the data with accounting systems and to report costs and consumption in spreadsheets (Excel, Google Sheets) without retyping. The BOM encoding ensures MS Excel compatibility "from the first click", and the escaping and formula protection make the file safe to pass on. It is a small feature that turns a dashboard into a tool embedded in a company's daily processes.

## Test scope and rationale

The testing strategy is the same for both applications: we test first the business rules and the places where a bug would be invisible to the naked eye (calculations, time boundaries, collisions, error mapping), and only then the presentation layer. We do not test trivial getters/setters or appearance (snapshots).

### Backend (49 tests, JUnit 5 + Mockito + Spring test slices)

The backend tests focus on critical business rules, edge cases and integration contracts (instead of testing trivial getters/setters):

1. **Domain unit tests (no Spring, millisecond execution):**
   * `TimeRangeTest` — boundary contact of ranges (`14:00` and `14:00` do not collide), partial overlap, full containment, validation of whole hours with any start minute.
   * `BookingTest` — domain factory and specifications (past start, duration outside `1–6h`, collision, ownership verification on cancellation).
   * `AvailableIntervalsMeanStrategyTest` — sum of clean sources, the `90%` completeness threshold boundary (`44/48` vs `43/48`), the `0`-slot case (`UNAVAILABLE`).
   * `ChargingWindowOptimizerTest` — crossing UTC midnight, a tie (the earlier window is chosen), handling of time gaps between intervals.
2. **Application layer tests (Mockito + fixed `Clock`):**
   * `BookingApplicationServiceTest` and `EnergyMixServiceTest` — verification of orchestration (pessimistic lock, nothing saved on conflict/validation failure, filtering of the UTC day boundary `23:30–00:00`).
   * `ChargingWindowServiceTest` — Smart Departure: the window always ends before departure (also across midnight), cleaner slots after the deadline are ignored, rounding to 30-minute slots, deadline validation (past, too soon, > 48 h) and `503` when data is missing.
3. **Integration and slice tests:**
   * `CarbonIntensityApiClientTest` (`@RestClientTest` + `MockRestServiceServer`) — deserialization of the `yyyy-MM-dd'T'HH:mm'Z'` format, empty response, `5xx` error and timeout (`SocketTimeoutException` → `ExternalEnergyDataUnavailableException`).
   * `BookingControllerWebMvcTest` (`@WebMvcTest`) — `@Valid` validation, missing `X-User-Id` (`400`), conflict (`409`), lack of permission (`403`), API unavailability (`503`), the `GET /api/charging-window/smart` contract, `404` (instead of `500`) for non-existent paths, and the `ProblemDetail` format.
   * `BookingPersistenceAdapterTest` (`@DataJpaTest` on H2 in `PostgreSQL` mode) — verification of the JPQL range-overlap query, independence of different chargers and result ordering.

### Frontend (25 tests, Vitest + React Testing Library, `npm test`)

The frontend tests check behaviour visible to the user (roles, labels, texts), and the HTTP layer is mocked at the `api/*` module level, so the tests depend neither on the backend nor on the network:

1. **Pure logic (the biggest risk of a silent bug):**
   * `smartDeparture.test.ts` — kWh from distance and consumption, rounding charging time up, choosing "today/tomorrow" for the departure time, savings scaled by the clean energy share.
   * `csvUtils.test.ts` — BOM, `;` separator, escaping (`;`, `,`, `"`), CSV injection protection, date format.
2. **Key flows in components:**
   * `CreateBookingForm.test.tsx` — blocking a booking in the past without calling the API, a correct payload (`end = start + duration`), an understandable message on a `409` collision.
   * `ChargingWindowOptimizer.test.tsx` — the result (start, end, clean energy %), re-querying after the charging time changes, handing the window over to the booking flow, Smart Departure mode (3 h for 150 km / 15 kWh / 11 kW, blocking above 6 h).
   * `MyBookingsList.test.tsx` — cancelling the chosen booking, CSV export disabled when the list is empty.
   * `EnergyMixSection.test.tsx` — three days, highlighting the cleanest day, marking incomplete data, a readable error with a retry option when the API is unavailable.
