package com.jakubstaniszewski.evcharging.backend.application.port.in;

import com.jakubstaniszewski.evcharging.backend.application.dto.ChargingWindowResult;

import java.time.Instant;

/**
 * Input port for "Smart Departure" planning: locating the cleanest continuous charging window
 * that finishes no later than the driver's departure time.
 */
public interface FindSmartChargingWindowUseCase {

    /**
     * Finds the continuous charging window of {@code durationHours} with the highest average
     * clean energy percentage that starts no earlier than the next half-hour slot and ends
     * no later than {@code deadline}.
     *
     * @param durationHours charging duration in whole hours (1–6)
     * @param deadline      latest acceptable window end (UTC), typically the planned departure time
     * @return optimal charging window ending on or before {@code deadline}
     */
    ChargingWindowResult findBestWindowBefore(int durationHours, Instant deadline);
}
