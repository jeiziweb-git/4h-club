import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateFarmBoundaryMetrics,
  formatAreaHectares,
  formatAreaSqMeters,
  getFarmBoundaryScopeKey,
  type FarmBoundaryGeoJson,
} from "../farm-boundary";
import { getSatelliteTileConfig, STREET_TILE_CONFIG } from "../farm-map-layers";

test("calculateFarmBoundaryMetrics computes Turf.js area and point count", () => {
  // ~100m x 100m square near Calapan City (~1 hectare = 10,000 m2)
  const polygon: FarmBoundaryGeoJson = {
    type: "Polygon",
    coordinates: [
      [
        [121.18, 13.41],
        [121.180923, 13.41],
        [121.180923, 13.410904],
        [121.18, 13.410904],
        [121.18, 13.41],
      ],
    ],
  };

  const metrics = calculateFarmBoundaryMetrics(polygon);
  assert.equal(metrics.pointCount, 4);
  assert.ok(
    metrics.areaSqMeters > 9000 && metrics.areaSqMeters < 11000,
    `Expected ~10,000 m², got ${metrics.areaSqMeters}`
  );
  assert.ok(
    metrics.areaHectares > 0.9 && metrics.areaHectares < 1.1,
    `Expected ~1.0 ha, got ${metrics.areaHectares}`
  );
  assert.match(formatAreaSqMeters(metrics.areaSqMeters), /m²$/);
  assert.match(formatAreaHectares(metrics.areaHectares), /ha$/);
});

test("calculateFarmBoundaryMetrics subtracts interior cutout hole area", () => {
  const outer = [
    [121.18, 13.41],
    [121.180923, 13.41],
    [121.180923, 13.410904],
    [121.18, 13.410904],
    [121.18, 13.41],
  ];
  const hole = [
    [121.1802, 13.4102],
    [121.1807, 13.4102],
    [121.1807, 13.4107],
    [121.1802, 13.4107],
    [121.1802, 13.4102],
  ];
  const withoutHole = calculateFarmBoundaryMetrics({
    type: "Polygon",
    coordinates: [outer],
  });
  const withHole = calculateFarmBoundaryMetrics({
    type: "Polygon",
    coordinates: [outer, hole],
  });
  assert.ok(
    withHole.areaSqMeters < withoutHole.areaSqMeters,
    "Polygon with cutout hole must have smaller area"
  );
  assert.equal(withHole.pointCount, 4);
});

test("calculateFarmBoundaryMetrics returns zero for null or incomplete polygons", () => {
  assert.deepEqual(calculateFarmBoundaryMetrics(null), {
    areaSqMeters: 0,
    areaHectares: 0,
    pointCount: 0,
  });
  assert.equal(getFarmBoundaryScopeKey(12), "farm:12");
  assert.equal(getFarmBoundaryScopeKey(null), "new");
});

test("map layer configs include OpenStreetMap street view and Esri satellite view", () => {
  assert.match(STREET_TILE_CONFIG.url, /openstreetmap\.org/);
  assert.match(STREET_TILE_CONFIG.attribution, /OpenStreetMap/);

  const sat = getSatelliteTileConfig();
  assert.ok(sat !== null);
  assert.match(sat.url, /arcgisonline\.com/);
  assert.match(sat.attribution, /Esri/);
});
