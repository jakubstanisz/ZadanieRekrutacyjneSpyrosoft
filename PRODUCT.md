# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Kierowcy samochodów elektrycznych (UK-grid), którzy planują ładowanie z wyprzedzeniem — typowo wieczorem, na telefonie lub laptopie — i chcą ładować w okresie najniższego śladu węglowego oraz zarezerwować ładowarkę. Użytkownik jest identyfikowany nagłówkiem `X-User-Id` (bez logowania).

## Product Purpose
EV Carbon Charge Optimizer pokazuje prognozowany miks energetyczny Wielkiej Brytanii, wyznacza najczystsze okno ładowania (1–6 h, jutro i pojutrze, UTC) i pozwala trwale zarezerwować ładowarkę w tym oknie. Sukces: kierowca w kilku krokach wybiera czyste okno i rezerwuje slot bez kolizji. Projekt to zadanie rekrutacyjne (Codibly IT Academy / Spyrosoft), więc dopracowanie i kompletność mają znaczenie dla oceny.

## Positioning
Czyste okno ładowania: wyznaczone z prognozy Carbon Intensity API (udział biomass, nuclear, hydro, wind, solar) i połączone z rezerwacją ładowarki w jednym przepływie. *(Potwierdzone przez użytkownika.)*

## Operating Context
- Dane: Carbon Intensity API (interwały 30 min, doba UTC = 48 slotów); status dnia `COMPLETE` (≥90% pokrycia), `PARTIAL` albo `UNAVAILABLE`.
- Backend: Java 25 + Spring Boot, Supabase PostgreSQL; wdrożony na Render. Frontend na Vercel.
- Rezerwacje: przedziały półotwarte `[start, end)`, 1–6 pełnych godzin, 409 przy nakładaniu; 4 przykładowe ładowarki (Hub-Alpha 150kW, Hub-Beta 22kW, Hub-Gamma 350kW, Hub-Delta 50kW).
- Błędy API w formacie ProblemDetail (400/403/404/409/503) — UI musi je obsługiwać czytelnie.

## Capabilities and Constraints
- Stack frontendu bez zmian: React 19, Vite, Tailwind 3, TanStack Query, Recharts, TypeScript. Nie migrować frameworka.
- Istniejący przełącznik jasny/ciemny motyw (`useTheme`) musi dalej działać.
- Interfejs jest po polsku; kopiowanie i nowe teksty po polsku.
- Brak fałszywych danych: żadnych wymyślonych statystyk, oszczędności, opinii ani liczników — tylko dane z API.
- Funkcja Smart Departure & Eco-Savings pokazuje szacunki CO₂ i oszczędności w zł. To jedyny wyjątek od zasady „brak zmyślonych oszczędności”: założenia (400/50 g CO₂ na kWh, taryfa 1,50/0,80 zł/kWh, skalowanie udziałem czystej energii w oknie) zatwierdził użytkownik i muszą być widoczne w interfejsie jako szacunek.
- Czasy w API są w UTC; prezentacja czasu musi być jednoznaczna dla użytkownika.

## Evidence on Hand
Realne dane z API (miks energetyczny, okna ładowania, ładowarki, rezerwacje). Brak: logo, zdjęć, opinii, danych o oszczędnościach/cenach — nie wymyślać.

## Product Principles
1. Czyste okno jest bohaterem: najpierw odpowiedź (kiedy ładować), potem szczegóły miksu.
2. Dane uczciwe i śledzone do źródła: częściowe lub niedostępne prognozy pokazywać wprost, nie ukrywać.
3. Od okna do rezerwacji bez tarcia: wynik optymalizacji prowadzi do rezerwacji w jednym przepływie.
4. Błędy (kolizje, 503) wyjaśniają, co zrobić dalej.
5. Praca na telefonie wieczorem: czytelność i obsługa dotykiem w obu motywach.

## Accessibility & Inclusion
Wymagany standard WCAG 2.1 AA: kontrast w obu motywach, pełna obsługa klawiaturą, czytelne etykiety i komunikaty błędów dla czytników ekranu, wykresy z alternatywą tekstową/danymi.
