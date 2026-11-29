package com.jakubstaniszewski.evcharging.backend.application.service;

import com.jakubstaniszewski.evcharging.backend.application.dto.ChargingWindowResult;
import com.jakubstaniszewski.evcharging.backend.application.exception.ExternalEnergyDataUnavailableException;
import com.jakubstaniszewski.evcharging.backend.domain.exception.BookingValidationException;
import com.jakubstaniszewski.evcharging.backend.domain.model.energy.EnergySource;
import com.jakubstaniszewski.evcharging.backend.domain.model.energy.GenerationInterval;
import com.jakubstaniszewski.evcharging.backend.domain.port.GenerationMixProvider;
import com.jakubstaniszewski.evcharging.backend.domain.service.ChargingWindowOptimizer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * Unit tests for the Smart Departure use case of {@link ChargingWindowService}.
 */
@ExtendWith(MockitoExtension.class)
class ChargingWindowServiceTest {

    /** 22:10 UTC, so the earliest start is rounded up to 22:30. */
    private static final Instant FIXED_NOW = Instant.parse("2026-12-01T22:10:00Z");
    private static final Instant EARLIEST_START = Instant.parse("2026-12-01T22:30:00Z");

    @Mock
    private GenerationMixProvider generationMixProvider;

    private ChargingWindowService service;

    @BeforeEach
    void setUp() {
        service = new ChargingWindowService(
                generationMixProvider,
                new ChargingWindowOptimizer(),
                Clock.fixed(FIXED_NOW, ZoneOffset.UTC)
        );
    }

    @Test
    void shouldFindCleanestWindowEndingBeforeDeadlineAcrossMidnight() {
        Instant deadline = Instant.parse("2026-12-02T07:00:00Z");
        // 22:30 -> 07:00 = 17 slots. Cleanest 2h block is 02:00-04:00.
        List<GenerationInterval> slots = timeline(EARLIEST_START, deadline, start ->
                !start.isBefore(Instant.parse("2026-12-02T02:00:00Z"))
                        && start.isBefore(Instant.parse("2026-12-02T04:00:00Z")) ? 90.0 : 30.0);
        when(generationMixProvider.fetchGenerationMix(EARLIEST_START, deadline)).thenReturn(slots);

        ChargingWindowResult result = service.findBestWindowBefore(2, deadline);

        assertThat(result.startTime()).isEqualTo(Instant.parse("2026-12-02T02:00:00Z"));
        assertThat(result.endTime()).isEqualTo(Instant.parse("2026-12-02T04:00:00Z"));
        assertThat(result.cleanEnergyPercentage()).isEqualTo(90.0);
        assertThat(result.partialData()).isFalse();
    }

    @Test
    void shouldIgnoreCleanerSlotsThatEndAfterDeadline() {
        Instant deadline = Instant.parse("2026-12-02T01:00:00Z");
        List<GenerationInterval> slots = new ArrayList<>(timeline(EARLIEST_START, deadline, start -> 40.0));
        // A very clean slot after the deadline must never be part of the window.
        slots.add(slot(Instant.parse("2026-12-02T01:00:00Z"), 100.0));
        slots.add(slot(Instant.parse("2026-12-02T01:30:00Z"), 100.0));
        when(generationMixProvider.fetchGenerationMix(EARLIEST_START, deadline)).thenReturn(slots);

        ChargingWindowResult result = service.findBestWindowBefore(1, deadline);

        assertThat(result.endTime()).isBeforeOrEqualTo(deadline);
        assertThat(result.cleanEnergyPercentage()).isEqualTo(40.0);
    }

    @Test
    void shouldRoundDeadlineDownToHalfHourSlotBoundary() {
        Instant deadline = Instant.parse("2026-12-02T01:10:00Z");
        Instant flooredDeadline = Instant.parse("2026-12-02T01:00:00Z");
        when(generationMixProvider.fetchGenerationMix(EARLIEST_START, flooredDeadline))
                .thenReturn(timeline(EARLIEST_START, flooredDeadline, start -> 55.0));

        ChargingWindowResult result = service.findBestWindowBefore(1, deadline);

        assertThat(result.endTime()).isBeforeOrEqualTo(flooredDeadline);
    }

    @Test
    void shouldRejectDeadlineInThePast() {
        assertThatThrownBy(() -> service.findBestWindowBefore(2, Instant.parse("2026-12-01T20:00:00Z")))
                .isInstanceOf(BookingValidationException.class)
                .hasMessageContaining("future");
        verifyNoInteractions(generationMixProvider);
    }

    @Test
    void shouldRejectDeadlineTooSoonForRequestedDuration() {
        // 22:30 earliest start + 3h = 01:30; deadline 00:30 cannot fit it.
        assertThatThrownBy(() -> service.findBestWindowBefore(3, Instant.parse("2026-12-02T00:30:00Z")))
                .isInstanceOf(BookingValidationException.class)
                .hasMessageContaining("too soon");
        verifyNoInteractions(generationMixProvider);
    }

    @Test
    void shouldRejectDeadlineBeyondForecastHorizon() {
        assertThatThrownBy(() -> service.findBestWindowBefore(2, Instant.parse("2026-12-04T00:00:00Z")))
                .isInstanceOf(BookingValidationException.class)
                .hasMessageContaining("within 48 hours");
        verifyNoInteractions(generationMixProvider);
    }

    @Test
    void shouldRejectChargingDurationOutsideAllowedRange() {
        assertThatThrownBy(() -> service.findBestWindowBefore(7, Instant.parse("2026-12-02T12:00:00Z")))
                .isInstanceOf(BookingValidationException.class);
    }

    @Test
    void shouldReportServiceUnavailableWhenForecastHasNoContiguousWindow() {
        Instant deadline = Instant.parse("2026-12-02T07:00:00Z");
        when(generationMixProvider.fetchGenerationMix(any(), any())).thenReturn(List.of());

        assertThatThrownBy(() -> service.findBestWindowBefore(2, deadline))
                .isInstanceOf(ExternalEnergyDataUnavailableException.class);
    }

    private List<GenerationInterval> timeline(Instant from, Instant to, Function<Instant, Double> cleanShare) {
        List<GenerationInterval> slots = new ArrayList<>();
        for (Instant cursor = from; cursor.isBefore(to); cursor = cursor.plusSeconds(1800)) {
            slots.add(slot(cursor, cleanShare.apply(cursor)));
        }
        return slots;
    }

    private GenerationInterval slot(Instant start, double windShare) {
        return new GenerationInterval(
                start,
                start.plusSeconds(1800),
                Map.of(EnergySource.WIND, windShare, EnergySource.GAS, 100.0 - windShare)
        );
    }
}
