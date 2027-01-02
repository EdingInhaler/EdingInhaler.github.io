import test from "node:test";
import assert from "node:assert/strict";
import {
  GTA_ACORNS,
  GTA_LANDMARKS,
  GTA_MISSIONS,
  GTA_RAMPS,
  GTA_SPEED_TRAPS,
  GTA_VEHICLES,
  GTA_WATER_ZONES,
  TERFENS_BOUNDS,
  classifyOsmPixel,
  createDefaultSave,
  distanceMeters,
  findNearestRoadPoint,
  getNearestDistrict,
  getTileBoundsForViewport,
  getVehicleDef,
  isPointInWater,
  latLngToWorld,
  resolveLandmarkCollisions,
  sanitizeSave,
  stepVehiclePhysics,
  worldToLatLng
} from "./engine.mjs";

test("latLngToWorld and worldToLatLng round-trip accurately for all 13 verified Terfens landmarks", () => {
  assert.equal(GTA_LANDMARKS.length, 13);
  for (const lm of GTA_LANDMARKS) {
    const w = latLngToWorld(lm.lat, lm.lng);
    const back = worldToLatLng(w.x, w.y);
    const errM = distanceMeters({ lat: lm.lat, lng: lm.lng }, back);
    assert.ok(errM < 0.05, `round-trip error too large for ${lm.id}: ${errM}m`);
    assert.ok(lm.lat >= TERFENS_BOUNDS.minLat && lm.lat <= TERFENS_BOUNDS.maxLat, `${lm.id} lat out of bounds`);
    assert.ok(lm.lng >= TERFENS_BOUNDS.minLng && lm.lng <= TERFENS_BOUNDS.maxLng, `${lm.id} lng out of bounds`);
  }
  const ff = GTA_LANDMARKS.find((l) => l.id === "feuerwehr");
  assert.ok(Math.abs(ff.lat - 47.323056) < 0.0001 && Math.abs(ff.lng - 11.641599) < 0.0001);
  const hsk = GTA_LANDMARKS.find((l) => l.id === "hausamkopf");
  assert.ok(Math.abs(hsk.lat - 47.325723) < 0.0001 && Math.abs(hsk.lng - 11.674077) < 0.0001);
});

test("getTileBoundsForViewport returns valid zoom-17 OSM tile coordinates around Terfens", () => {
  const tiles = getTileBoundsForViewport(0, 0, 1280, 720, 4.2, 17);
  assert.ok(tiles.length >= 4, "expected at least 4 tiles for 1280x720 viewport");
  for (const t of tiles) {
    assert.equal(t.z, 17);
    assert.ok(t.tx >= 69000 && t.tx <= 70500, `unexpected tx=${t.tx}`);
    assert.ok(t.ty >= 45500 && t.ty <= 46500, `unexpected ty=${t.ty}`);
    assert.ok(t.dw > 0 && t.dh > 0);
  }
});

test("all vehicles, missions, and 15 Golden Acorns pass schema and Terfens-bounds validation", () => {
  assert.equal(GTA_VEHICLES.length, 8);
  assert.equal(GTA_MISSIONS.length, 8);
  assert.equal(GTA_ACORNS.length, 15);

  const lmIds = new Set(GTA_LANDMARKS.map((l) => l.id));
  for (const v of GTA_VEHICLES) {
    if (v.spawnLandmarkId) assert.ok(lmIds.has(v.spawnLandmarkId), `missing spawnLandmarkId ${v.spawnLandmarkId}`);
  }

  const ids = new Set();
  for (const m of GTA_MISSIONS) {
    assert.ok(!ids.has(m.id), `duplicate mission id: ${m.id}`);
    ids.add(m.id);
    assert.ok(m.rewardCash >= 500 && m.timeLimitSec >= 60);
    assert.ok(Array.isArray(m.steps) && m.steps.length >= 2);
    for (const step of m.steps) {
      assert.ok(step.lat >= TERFENS_BOUNDS.minLat && step.lat <= TERFENS_BOUNDS.maxLat, `${m.id} step lat`);
      assert.ok(step.lng >= TERFENS_BOUNDS.minLng && step.lng <= TERFENS_BOUNDS.maxLng, `${m.id} step lng`);
    }
  }

  for (const acorn of GTA_ACORNS) {
    assert.ok(acorn.lat >= TERFENS_BOUNDS.minLat && acorn.lat <= TERFENS_BOUNDS.maxLat, `${acorn.id} lat`);
    assert.ok(acorn.lng >= TERFENS_BOUNDS.minLng && acorn.lng <= TERFENS_BOUNDS.maxLng, `${acorn.id} lng`);
  }

  assert.equal(getNearestDistrict(47.3220, 11.6570), "Weißlahn & Forchat");
  assert.equal(getNearestDistrict(47.3352, 11.6396), "Umlberg");
});

test("classifyOsmPixel matches real Terfens OSM tile colors and findNearestRoadPoint snaps accurately", () => {
  assert.equal(classifyOsmPixel(255, 255, 255), "road");
  assert.equal(classifyOsmPixel(238, 238, 238), "road");
  assert.equal(classifyOsmPixel(247, 250, 191), "road");
  assert.equal(classifyOsmPixel(252, 214, 164), "road");
  assert.equal(classifyOsmPixel(232, 146, 162), "road");
  assert.equal(classifyOsmPixel(217, 208, 201), "building");
  assert.equal(classifyOsmPixel(195, 182, 171), "building");
  assert.equal(classifyOsmPixel(170, 211, 223), "water");
  assert.equal(classifyOsmPixel(205, 235, 176), "offroad");
  assert.equal(classifyOsmPixel(173, 209, 158), "offroad");
  assert.equal(classifyOsmPixel(238, 240, 213), "offroad");
  assert.equal(classifyOsmPixel(242, 239, 233), "offroad");

  const nearest = findNearestRoadPoint(10, 10, [{ x: 100, y: 100 }, { x: 12, y: 14 }, { x: -50, y: 20 }]);
  assert.deepEqual(nearest, { x: 12, y: 14 });
});

test("stepVehiclePhysics accelerates, turns, drifts, and boosts accurately", () => {
  const makeCar = () => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    speed: 0,
    forwardSpeed: 0,
    lateralSlip: 0,
    isDrifting: false,
    isBoosting: false,
    typeId: "sport",
    def: getVehicleDef("sport")
  });

  const normalCar = makeCar();
  const boostCar = makeCar();
  for (let i = 0; i < 40; i += 1) {
    stepVehiclePhysics(normalCar, { throttle: 1, steer: 0, drift: false, boost: false }, 0.05);
    stepVehiclePhysics(boostCar, { throttle: 1, steer: 0, drift: false, boost: true }, 0.05);
  }
  assert.ok(normalCar.speed > 20, `expected normalCar speed > 20, got ${normalCar.speed}`);
  assert.ok(boostCar.speed > normalCar.speed, "boost should be faster than normal acceleration");

  const driftCar = makeCar();
  for (let i = 0; i < 20; i += 1) {
    stepVehiclePhysics(driftCar, { throttle: 1, steer: 0, drift: false, boost: false }, 0.05);
  }
  for (let i = 0; i < 10; i += 1) {
    stepVehiclePhysics(driftCar, { throttle: 1, steer: 1, drift: true, boost: false }, 0.05);
  }
  assert.ok(driftCar.angle > 0.4, "car should turn right under steer input");
  assert.ok(driftCar.lateralSlip > 2.2, `expected drift lateralSlip > 2.2, got ${driftCar.lateralSlip}`);
  assert.equal(driftCar.isDrifting, true);
});

test("water zone, speed traps, ramps, landmark collisions, and v59 save stats work", () => {
  assert.equal(GTA_WATER_ZONES.length, 1);
  assert.equal(GTA_SPEED_TRAPS.length, 3);
  assert.equal(GTA_RAMPS.length, 5);

  for (const item of [...GTA_WATER_ZONES, ...GTA_SPEED_TRAPS, ...GTA_RAMPS]) {
    assert.ok(item.lat >= TERFENS_BOUNDS.minLat && item.lat <= TERFENS_BOUNDS.maxLat, `${item.id} lat`);
    assert.ok(item.lng >= TERFENS_BOUNDS.minLng && item.lng <= TERFENS_BOUNDS.maxLng, `${item.id} lng`);
  }

  const lakeCenter = latLngToWorld(GTA_WATER_ZONES[0].lat, GTA_WATER_ZONES[0].lng);
  assert.equal(isPointInWater(lakeCenter.x, lakeCenter.y), true);
  assert.equal(isPointInWater(0, 0), false);

  const lms = [
    { id: "solid", x: 0, y: 0, widthM: 20, heightM: 14, isGarage: false },
    { id: "garage", x: 100, y: 0, widthM: 20, heightM: 14, isGarage: true }
  ];
  const veh = { x: 8, y: 0, vx: -12, vy: 0 };
  const col = resolveLandmarkCollisions(veh, lms, 2);
  assert.equal(col.hit, true);
  assert.ok(veh.x >= 11.9, `expected pushed outside x >= 12, got ${veh.x}`);
  const gVeh = { x: 100, y: 0, vx: 10, vy: 0 };
  assert.equal(resolveLandmarkCollisions(gVeh, lms, 2).hit, false);
});

test("sanitizeSave handles invalid inputs and preserves valid progress", () => {
  const def = createDefaultSave();
  assert.deepEqual(sanitizeSave(null), def);
  assert.deepEqual(sanitizeSave("broken"), def);

  const sanitized = sanitizeSave({
    cash: 2450.7,
    respect: 55,
    completedMissions: ["pommes-express", "fake-mission", "pommes-express"],
    collectedAcorns: ["acorn-01", "acorn-99"],
    ownedVehicles: ["vvtbus", "ufo"],
    stats: { topSpeedKmh: 168.4, distanceKm: 12.3, carsStolen: 4, starsEvaded: 2, bestTrapKmh: 142.8, bestJumpM: 38.5 }
  });
  assert.equal(sanitized.cash, 2451);
  assert.equal(sanitized.respect, 55);
  assert.deepEqual(sanitized.completedMissions, ["pommes-express"]);
  assert.deepEqual(sanitized.collectedAcorns, ["acorn-01"]);
  assert.ok(sanitized.ownedVehicles.includes("vvtbus"));
  assert.ok(sanitized.ownedVehicles.includes("traktor"));
  assert.ok(!sanitized.ownedVehicles.includes("ufo"));
  assert.equal(sanitized.stats.carsStolen, 4);
  assert.equal(sanitized.stats.bestTrapKmh, 142.8);
  assert.equal(sanitized.stats.bestJumpM, 38.5);
});
