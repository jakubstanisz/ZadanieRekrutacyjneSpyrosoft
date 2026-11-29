package com.jakubstaniszewski.evcharging.backend.application.service;

import com.jakubstaniszewski.evcharging.backend.application.dto.ChargingWindowResult;
import com.jakubstaniszewski.evcharging.backend.application.exception.ExternalEnergyDataUnavailableException;
import com.jakubstaniszewski.evcharging.backend.application.port.in.FindBestChargingWindowUseCase;
import com.jakubstaniszewski.evcharging.backend.application.port.in.FindSmartChargingWindowUseCase;
import com.jakubstaniszewski.evcharging.backend.domain.exception.BookingValidationException;
import com.jakubstaniszewski.evcharging.backend.domain.model.energy.ChargingWindow;
import com.jakubstaniszewski.evcharging.backend.domain.model.energy.GenerationInterval;
import com.jakubstaniszewski.evcharging.backend.domain.port.GenerationMixProvider;
import com.jakubstaniszewski.evcharging.backend.domain.service.AvailableIntervalsMeanStrategy;
import com.jakubstaniszewski.evcharging.backend.domain.service.ChargingWindowOptimizer;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;

/**
 * Application service coordinating forecast retrieval and optimal charging window computation.
 * <p>
 * Supports two planning modes:
 * <ul>
 *     <li>fixed horizon: the upcoming two UTC days (tomorrow and the day after tomorrow),</li>
 *     <li>Smart Departure: from the next half-hour slot up to the driver's departure deadline.</li>
 * </ul>
 */
@Service
public class ChargingWindowService implements FindBestChargingWindowUseCase, FindSmartChargingWindowUseCase {

    private static final int FORECAST_DAYS = 2;
    private static final Duration SLOT_LENGTH = Duration.ofMinutes(30);
    private static final Duration SMART_MAX_HORIZON = Duration.ofHours(48);
    private static final int EXPECTED_FORECAST_INTERVALS =
            FORECAST_DAYS * AvailableIntervalsMeanStrategy.EXPECTED_INTERVALS_PER_DAY;

    private final GenerationMixProvider generationMixProvider;
    private final ChargingWindowOptimizer windowOptimizer;
    private final Clock clock;

    /**
     * Creates a new {@link ChargingWindowService}.
     *
     * @param generationMixProvider output port providing generation forecast intervals
     * @param windowOptimizer       domain service calculating the optimal window
     * @param clock                 UTC clock reference
     */
    public ChargingWindowService(
            GenerationMixProvider generationMixProvider,
            ChargingWindowOptimizer windowOptimizer,
            Clock clock
    ) {
        this.generationMixProvider = generationMixProvider;
        this.windowOptimizer = windowOptimizer;
        this.clock = clock;
    }

    @Override
    public ChargingWindowResult findBestWindow(int durationHours) {
        validateDuration(durationHours);

        LocalDate todayUtc = LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC);
        LocalDate tomorrowUtc = todayUtc.plusDays(1);
        Instant from = tomorrowUtc.atStartOfDay(ZoneOffset.UTC).toInstant();
        Instant to = tomorrowUtc.plusDays(FORECAST_DAYS).atStartOfDay(ZoneOffset.UTC).toInstant();

        List<GenerationInterval> rawIntervals = generationMixProvider.fetchGenerationMix(from, to);
        List<GenerationInterval> forecastIntervals = filterToHorizon(rawIntervals, from, to);

        ChargingWindow bestWindow = windowOptimizer
                .findBestWindow(forecastIntervals, durationHours, EXPECTED_FORECAST_INTERVALS)
                .orElseThrow(() -> new ExternalEnergyDataUnavailableException(
                        "Insufficient contiguous forecast intervals to compute a %d-hour charging window"
                                .formatted(durationHours)
                ));

        return toResult(bestWindow);
    }

    @Override
    public ChargingWindowResult findBestWindowBefore(int durationHours, Instant deadline) {
        validateDuration(durationHours);
        if (deadline == null) {
            throw new BookingValidationException("Departure deadline must be provided");
        }

        Instant earliestStart = ceilToSlot(clock.instant());
        Instant latestEnd = floorToSlot(deadline);
        Duration chargingDuration = Duration.ofHours(durationHours);

        if (!latestEnd.isAfter(earliestStart)) {
            throw new BookingValidationException("Departure deadline must be in the future");
        }
        if (latestEnd.minus(chargingDuration).isBefore(earliestStart)) {
            throw new BookingValidationException(
                    "Departure deadline is too soon to fit a %d-hour charging window".formatted(durationHours)
            );
        }
        if (latestEnd.isAfter(earliestStart.plus(SMART_MAX_HORIZON))) {
            throw new BookingValidationException(
                    "Departure deadline must be within %d hours from now".formatted(SMART_MAX_HORIZON.toHours())
            );
        }

        List<GenerationInterval> rawIntervals = generationMixProvider.fetchGenerationMix(earliestStart, latestEnd);
        List<GenerationInterval> eligibleIntervals = rawIntervals == null
                ? List.of()
                : rawIntervals.stream()
                        .filter(interval -> !interval.from().isBefore(earliestStart) && !interval.to().isAfter(latestEnd))
                        .toList();
        int expectedIntervals = (int) Duration.between(earliestStart, latestEnd).dividedBy(SLOT_LENGTH);

        ChargingWindow bestWindow = windowOptimizer
                .findBestWindow(eligibleIntervals, durationHours, expectedIntervals)
                .orElseThrow(() -> new ExternalEnergyDataUnavailableException(
                        "Insufficient contiguous forecast intervals to fit a %d-hour charging window before departure"
                                .formatted(durationHours)
                ));

        return toResult(bestWindow);
    }

    private void validateDuration(int durationHours) {
        if (durationHours < ChargingWindowOptimizer.MIN_DURATION_HOURS
                || durationHours > ChargingWindowOptimizer.MAX_DURATION_HOURS) {
            throw new BookingValidationException(
                    "Charging duration must be between %d and %d hours"
                            .formatted(ChargingWindowOptimizer.MIN_DURATION_HOURS, ChargingWindowOptimizer.MAX_DURATION_HOURS)
            );
        }
    }

    private static Instant floorToSlot(Instant instant) {
        long slotSeconds = SLOT_LENGTH.toSeconds();
        long epochSeconds = instant.getEpochSecond();
        return Instant.ofEpochSecond(Math.floorDiv(epochSeconds, slotSeconds) * slotSeconds);
    }

    private static Instant ceilToSlot(Instant instant) {
        Instant floored = floorToSlot(instant);
        return floored.equals(instant) ? floored : floored.plus(SLOT_LENGTH);
    }

    private static ChargingWindowResult toResult(ChargingWindow window) {
        return new ChargingWindowResult(
                window.startTime(),
                window.endTime(),
                window.cleanEnergyPercentage(),
                window.partialData()
        );
    }

    private List<GenerationInterval> filterToHorizon(
            List<GenerationInterval> intervals,
            Instant from,
            Instant to
    ) {
        if (intervals == null || intervals.isEmpty()) {
            return List.of();
        }
        return intervals.stream()
                .filter(interval -> !interval.from().isBefore(from) && interval.from().isBefore(to))
                .toList();
    }
}
