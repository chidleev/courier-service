'use strict';

const EARTH_RADIUS_METERS = 6371000;

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

/** Расстояние между двумя точками по формуле гаверсинуса, метры. */
function haversineMeters(origin, destination) {
  const lat1 = toRadians(origin.latitude);
  const lat2 = toRadians(destination.latitude);
  const deltaLat = toRadians(destination.latitude - origin.latitude);
  const deltaLon = toRadians(destination.longitude - origin.longitude);

  const a =
    Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) * Math.sin(deltaLon / 2);

  return Math.round(2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(a)));
}

/**
 * Оценка времени в пути для mock-режима картографического сервиса.
 * distanceMeters – расстояние по дорогам, speedKmh – средняя скорость.
 */
function estimateDurationSeconds(distanceMeters, speedKmh) {
  const metersPerSecond = (speedKmh * 1000) / 3600;
  if (metersPerSecond <= 0) return 0;
  return Math.round(distanceMeters / metersPerSecond);
}

function assertCoordinates(latitude, longitude) {
  return (
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

module.exports = {
  haversineMeters,
  estimateDurationSeconds,
  assertCoordinates,
};
