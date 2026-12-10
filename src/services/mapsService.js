'use strict';

/**
 * Картографический сервис с двумя режимами. mock считает расстояние
 * по гаверсинусу и средней скорости, ors обращается к openrouteservice
 * (/v2/directions и /v2/matrix). При ошибке ORS выбрасывается UpstreamError,
 * а доставка остаётся в поиске курьера до следующей попытки планировщика.
 */
const axios = require('axios');

const config = require('../config');
const logger = require('../utils/logger');
const { haversineMeters, estimateDurationSeconds } = require('../utils/geo');
const { UpstreamError, ValidationError } = require('../domain/errors');

/**
 * Клиент openrouteservice. В mock-режиме не используется: расстояние
 * считается локально по формуле гаверсинуса с коэффициентом дорог.
 */
const http = axios.create({
  baseURL: config.maps.baseUrl,
  timeout: config.maps.timeoutMs,
});

/** Проверяет, что точка содержит числовые latitude и longitude. */
function validatePoint(point, field) {
  if (
    !point ||
    typeof point.latitude !== 'number' ||
    typeof point.longitude !== 'number' ||
    Number.isNaN(point.latitude) ||
    Number.isNaN(point.longitude)
  ) {
    throw new ValidationError(`Некорректные координаты точки ${field}`);
  }
}

/**
 * Mock-маршрут: прямое расстояние по гаверсинусу умножается на коэффициент
 * дорожной сети (MOCK_ROAD_FACTOR), время считается по средней скорости.
 */
function mockRoute(origin, destination) {
  const straightDistance = haversineMeters(origin, destination);
  const distanceMeters = Math.round(straightDistance * config.maps.mockRoadFactor);
  const durationSeconds = estimateDurationSeconds(distanceMeters, config.maps.mockSpeedKmh);

  return {
    provider: 'mock',
    distanceMeters,
    durationSeconds,
    geometry: [
      { latitude: origin.latitude, longitude: origin.longitude },
      { latitude: destination.latitude, longitude: destination.longitude },
    ],
  };
}

/** Маршрут между двумя точками: расстояние, время и геометрия. */
async function getRoute(origin, destination) {
  validatePoint(origin, 'origin');
  validatePoint(destination, 'destination');

  if (config.maps.provider === 'mock') {
    return mockRoute(origin, destination);
  }

  if (!config.maps.apiKey) {
    throw new UpstreamError('MAPS_NOT_CONFIGURED', 'Не задан ORS_API_KEY для картографического сервиса');
  }

  try {
    const { data } = await http.post(
      `/v2/directions/${config.maps.profile}/geojson`,
      {
        coordinates: [
          [origin.longitude, origin.latitude],
          [destination.longitude, destination.latitude],
        ],
      },
      { headers: { Authorization: config.maps.apiKey } }
    );

    const feature = data?.features?.[0];
    if (!feature?.properties?.summary) {
      throw new Error('Ответ openrouteservice не содержит summary');
    }

    const { distance, duration } = feature.properties.summary;
    const coordinates = feature.geometry?.coordinates || [];

    return {
      provider: 'ors',
      distanceMeters: Math.round(distance),
      durationSeconds: Math.round(duration),
      geometry: coordinates.map(([longitude, latitude]) => ({ latitude, longitude })),
    };
  } catch (error) {
    logger.warn('Не удалось рассчитать маршрут через openrouteservice', {
      message: error.message,
    });
    throw new UpstreamError('MAPS_UNAVAILABLE', 'Картографический сервис временно недоступен');
  }
}

/**
 * Матрица расстояний и времени между наборами точек.
 * Возвращает массивы distances[i][j] (метры) и durations[i][j] (секунды).
 */
async function getMatrix(sources, destinations) {
  sources.forEach((point, index) => validatePoint(point, `sources[${index}]`));
  destinations.forEach((point, index) => validatePoint(point, `destinations[${index}]`));

  if (config.maps.provider === 'mock') {
    return {
      provider: 'mock',
      distances: sources.map((source) =>
        destinations.map((destination) =>
          Math.round(haversineMeters(source, destination) * config.maps.mockRoadFactor)
        )
      ),
      durations: sources.map((source) =>
        destinations.map((destination) =>
          estimateDurationSeconds(
            Math.round(haversineMeters(source, destination) * config.maps.mockRoadFactor),
            config.maps.mockSpeedKmh
          )
        )
      ),
    };
  }

  if (!config.maps.apiKey) {
    throw new UpstreamError('MAPS_NOT_CONFIGURED', 'Не задан ORS_API_KEY для картографического сервиса');
  }

  const locations = [...sources, ...destinations].map((point) => [point.longitude, point.latitude]);
  const sourceIndexes = sources.map((_, index) => index);
  const destinationIndexes = destinations.map((_, index) => sources.length + index);

  try {
    const { data } = await http.post(
      `/v2/matrix/${config.maps.profile}`,
      {
        locations,
        sources: sourceIndexes,
        destinations: destinationIndexes,
        metrics: ['distance', 'duration'],
      },
      { headers: { Authorization: config.maps.apiKey } }
    );

    return {
      provider: 'ors',
      distances: data.distances,
      durations: data.durations,
    };
  } catch (error) {
    logger.warn('Не удалось получить матрицу расстояний openrouteservice', {
      message: error.message,
    });
    throw new UpstreamError('MAPS_UNAVAILABLE', 'Картографический сервис временно недоступен');
  }
}

module.exports = {
  getRoute,
  getMatrix,
  provider: config.maps.provider,
};
