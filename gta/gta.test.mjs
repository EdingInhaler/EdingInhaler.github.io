import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  GTA_ACORNS,
  GTA_LANDMARKS,
  GTA_MISSIONS,
  GTA_RAMPS,
  GTA_SPEED_TRAPS,
  GTA_VEHICLES,
  GTA_WATER_ZONES,
  TERFENS_BOUNDS,
  buildBuildingGrid,
  buildRoadGraph,
  buildRoadGrid,
  classifyOsmPixel,
  createDefaultSave,
  distanceMeters,
  extractBuildingsFromOsmPixels,
  findNearestRoadPoint,
  findNearestRoadSegmentPoint,
  findRoadPath,
  getNearestDistrict,
  getTileBoundsForViewport,
  getTileCoordsForWorldRadius,
  getVehicleDef,
  isConvexPolygon,
  isPointInWater,
  isPointOnRealRoad,
  latLngToWorld,
  resolveLandmarkCollisions,
  resolveRealBuildingsCollision,
  sanitizeSave,
  stepVehiclePhysics,
  triangulatePolygon2D,
  worldToLatLng
} from "./engine.mjs";
import {
  CAMERA_MODES,
  mat4FromHeading,
  mat4LookAt,
  mat4Multiply,
  mat4Perspective,
  projectWorldToScreen
} from "./renderer3d.mjs";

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

test("3D math projection, right-handed heading convention, and tile radius helper work", () => {
  assert.deepEqual(CAMERA_MODES, ["chase", "hood", "bird"]);

  const tiles = getTileCoordsForWorldRadius(0, 0, 340, 17);
  assert.ok(tiles.length >= 4, `expected >= 4 tiles for 340m radius, got ${tiles.length}`);
  for (const t of tiles) {
    assert.equal(t.z, 17);
    assert.ok(t.sizeWorld > 150 && t.sizeWorld < 260, `unexpected tile sizeWorld=${t.sizeWorld}`);
  }

  // Camera at (-15, 8, 0) looking East toward (+15, 1, 0), +Y up
  // In +X East / +Y Up / +Z South: right hand points South (+Z)!
  const proj = mat4Perspective((60 * Math.PI) / 180, 16 / 9, 0.5, 1000);
  const view = mat4LookAt([-15, 8, 0], [15, 1, 0], [0, 1, 0]);
  const vp = mat4Multiply(proj, view);

  const centerPt = projectWorldToScreen(15, 1, 0, vp, 1280, 720);
  assert.equal(centerPt.visible, true);
  assert.ok(Math.abs(centerPt.x - 640) < 1, `expected center X ~640, got ${centerPt.x}`);
  assert.ok(Math.abs(centerPt.y - 360) < 1, `expected center Y ~360, got ${centerPt.y}`);

  const rightPt = projectWorldToScreen(15, 1, 10, vp, 1280, 720);
  const leftPt = projectWorldToScreen(15, 1, -10, vp, 1280, 720);
  assert.ok(rightPt.x > centerPt.x, `+Z South should project RIGHT when looking East (${rightPt.x} vs ${centerPt.x})`);
  assert.ok(leftPt.x < centerPt.x, `-Z North should project LEFT when looking East (${leftPt.x} vs ${centerPt.x})`);

  const behindPt = projectWorldToScreen(-40, 1, 0, vp, 1280, 720);
  assert.equal(behindPt.visible, false);

  // Heading basis check: yaw=0 -> forward (+1,0,0), right (0,0,+1)
  const m = mat4FromHeading(10, 2, 20, 0, 1, 1, 1);
  assert.ok(Math.abs(m[0] - 1) < 1e-6 && Math.abs(m[2]) < 1e-6);
  assert.ok(Math.abs(m[8]) < 1e-6 && Math.abs(m[10] - 1) < 1e-6);
  assert.equal(m[12], 10);
  assert.equal(m[13], 2);
  assert.equal(m[14], 20);
});

test("stepVehiclePhysics smoothly interpolates steerAngle and dampens turning at high speed", () => {
  const car = {
    x: 0,
    y: 0,
    vx: 10,
    vy: 0,
    angle: 0,
    steerAngle: 0,
    speed: 10,
    forwardSpeed: 10,
    lateralSlip: 0,
    isDrifting: false,
    isBoosting: false,
    typeId: "sport",
    def: getVehicleDef("sport")
  };

  stepVehiclePhysics(car, { throttle: 1, steer: 1, drift: false, boost: false }, 0.02);
  assert.ok(car.steerAngle > 0.1 && car.steerAngle < 0.5, `expected smooth partial steerAngle, got ${car.steerAngle}`);
  for (let i = 0; i < 20; i += 1) {
    stepVehiclePhysics(car, { throttle: 0.2, steer: 0, drift: false, boost: false }, 0.05);
  }
  assert.equal(car.steerAngle, 0, "steerAngle should smoothly recenter to 0 when released");

  const slowCar = { ...car, vx: 8, vy: 0, angle: 0, steerAngle: 1, speed: 8, forwardSpeed: 8 };
  const fastCar = { ...car, vx: 34, vy: 0, angle: 0, steerAngle: 1, speed: 34, forwardSpeed: 34 };
  stepVehiclePhysics(slowCar, { throttle: 0.5, steer: 1, drift: false, boost: false }, 0.05);
  stepVehiclePhysics(fastCar, { throttle: 0.5, steer: 1, drift: false, boost: false }, 0.05);
  assert.ok(slowCar.angle > fastCar.angle, `expected high-speed turn damping (${slowCar.angle} vs ${fastCar.angle})`);
});

test("separate parentMat is preserved when multiplying local part transforms (v62 black-car regression)", () => {
  const parentMat = mat4FromHeading(50, 0, -25, 0.7, 1, 1, 1);
  const snapshot = new Float32Array(parentMat);
  const localScratch = mat4FromHeading(2, 1.2, 0, 0.3, 4.6, 0.7, 2.05);
  const out = mat4Multiply(parentMat, localScratch);
  assert.deepEqual(Array.from(parentMat), Array.from(snapshot));
  assert.ok(Math.hypot(out[12] - 50, out[14] + 25) > 1.5, "local offset should translate relative to parent");
});

test("extractBuildingsFromOsmPixels extracts discrete 3D houses with valid bounds and heights", () => {
  const rgba = new Uint8Array(256 * 256 * 4);
  const paintBlock = (x0, y0, x1, y1, r, g, b) => {
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const idx = (y * 256 + x) * 4;
        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = 255;
      }
    }
  };
  // Meadow background (#cdebb0)
  paintBlock(0, 0, 256, 256, 205, 235, 176);
  // Two separate real OSM buildings (#d9d0c9)
  paintBlock(20, 20, 44, 36, 217, 208, 201);
  paintBlock(160, 140, 180, 172, 217, 208, 201);

  const buildings = extractBuildingsFromOsmPixels(rgba, 0, 0, 200);
  assert.equal(buildings.length, 2);
  for (const b of buildings) {
    assert.ok(b.x > 0 && b.x < 200 && b.y > 0 && b.y < 200);
    assert.ok(b.w >= 4.5 && b.d >= 4.5);
    assert.ok(b.h >= 4.6 && b.h <= 9.8);
    assert.ok(b.u >= 0 && b.u <= 1 && b.v >= 0 && b.v <= 1);
  }
  assert.equal(buildings[0].yaw, 0, "wider building should orient along X");
  assert.equal(buildings[1].yaw, Math.PI / 2, "taller building should rotate 90 deg");
});

test("real Terfens building and road datasets load with valid geometry and smooth wall-sliding collision (v65)", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const rawBuildings = JSON.parse(readFileSync(join(here, "..", "assets", "data", "terfens-buildings.json"), "utf8"));
  const rawRoads = JSON.parse(readFileSync(join(here, "..", "assets", "data", "terfens-roads.json"), "utf8"));

  assert.ok(Array.isArray(rawBuildings) && rawBuildings.length >= 1000, `expected >= 1000 buildings, got ${rawBuildings.length}`);
  assert.ok(Array.isArray(rawRoads) && rawRoads.length >= 500, `expected >= 500 roads, got ${rawRoads.length}`);

  const bGrid = buildBuildingGrid(rawBuildings, 64);
  const rGrid = buildRoadGrid(rawRoads, 64);
  assert.equal(bGrid.list.length, rawBuildings.length);
  assert.ok(bGrid.tiles.size >= 10, `expected multiple zoom-17 tile batches, got ${bGrid.tiles.size}`);
  assert.ok(rGrid.segments.length >= 1000, `expected >= 1000 road segments, got ${rGrid.segments.length}`);

  // Synthetic square building centered at (0, 0), size 20x20 (-10..10), signedArea > 0 matching JSON
  const testGrid = buildBuildingGrid([[[[-10, -10], [10, -10], [10, 10], [-10, 10]], 6, 2.5, 1]], 64);
  const car = { x: 11.2, y: 0, vx: -10, vy: 8, speed: Math.hypot(-10, 8) };
  const col = resolveRealBuildingsCollision(car, testGrid, 2.0);
  assert.equal(col.hit, true);
  assert.ok(car.x >= 11.99, `expected car pushed outside x >= 12, got ${car.x}`);
  assert.ok(car.vy > 6.5, `expected tangential velocity preserved for wall sliding, got vy=${car.vy}`);
  assert.ok(Math.hypot(car.vx, car.vy) > 6.5, "car should slide smoothly instead of sticking at 0 km/h");

  // Inside-polygon fallback should also push cleanly out
  const stuck = { x: 1, y: 0, vx: 0, vy: 0, speed: 0 };
  const colIn = resolveRealBuildingsCollision(stuck, testGrid, 2.0);
  assert.equal(colIn.hit, true);
  assert.ok(Math.abs(stuck.x) >= 11.9 || Math.abs(stuck.y) >= 11.9, "entity inside polygon must be ejected");

  // Vector road membership & segment snapping
  const testRoads = buildRoadGrid([[4.5, [[0, 0], [100, 0]]]], 64);
  assert.equal(isPointOnRealRoad(50, 3, testRoads, 2.5), true);
  assert.equal(isPointOnRealRoad(50, 20, testRoads, 2.5), false);
  const snap = findNearestRoadSegmentPoint(42, 9, testRoads);
  assert.ok(Math.abs(snap.x - 42) < 0.01 && Math.abs(snap.y) < 0.01);
  assert.ok(Math.abs(snap.angle) < 0.01, "horizontal eastbound road should have angle ~0");
});

test("zero buildings overlap road centerlines, ear clipping keeps L-shape interior, and A* routes across real Terfens streets (v66)", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const rawBuildings = JSON.parse(readFileSync(join(here, "..", "assets", "data", "terfens-buildings.json"), "utf8"));
  const rawRoads = JSON.parse(readFileSync(join(here, "..", "assets", "data", "terfens-roads.json"), "utf8"));
  const bGrid = buildBuildingGrid(rawBuildings, 64);
  const rGrid = buildRoadGrid(rawRoads, 64);

  const pointInPoly = (px, py, pts) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  };

  let overlaps = 0;
  for (const s of rGrid.segments) {
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const px = s.x1 + (s.x2 - s.x1) * t;
      const py = s.y1 + (s.y2 - s.y1) * t;
      const cell = bGrid.grid.get(`${Math.floor(px / 64)},${Math.floor(py / 64)}`);
      if (!cell) continue;
      for (const b of cell) {
        if (pointInPoly(px, py, b.pts)) overlaps += 1;
      }
    }
  }
  assert.equal(overlaps, 0, `expected 0 buildings overlapping road centerlines, found ${overlaps}`);

  // L-shape polygon (positive signed area = 300)
  const lShape = [[0, 0], [20, 0], [20, 10], [10, 10], [10, 20], [0, 20]];
  assert.equal(isConvexPolygon(lShape), false);
  const tris = triangulatePolygon2D(lShape);
  assert.equal(tris.length, 4);
  let totalArea = 0;
  for (const [i0, i1, i2] of tris) {
    const a = lShape[i0], b = lShape[i1], c = lShape[i2];
    const cx = (a[0] + b[0] + c[0]) / 3;
    const cy = (a[1] + b[1] + c[1]) / 3;
    assert.equal(pointInPoly(cx, cy, lShape), true, `triangle centroid (${cx},${cy}) must lie inside L-shape`);
    totalArea += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * 0.5;
  }
  assert.ok(Math.abs(totalArea - 300) < 1e-4, `expected L-shape area 300, got ${totalArea}`);

  // Real street-following A* routes across Terfens
  const graph = buildRoadGraph(rawRoads, 1.5, 64);
  const dp = GTA_LANDMARKS.find((l) => l.id === "dorfplatz");
  const start = latLngToWorld(dp.lat, dp.lng);
  for (const targetId of ["feuerwehr", "weisslahn"]) {
    const lm = GTA_LANDMARKS.find((l) => l.id === targetId);
    const end = latLngToWorld(lm.lat, lm.lng);
    const path = findRoadPath(start.x, start.y, end.x, end.y, graph);
    assert.ok(path.length > 5, `expected multi-hop street path from Dorfplatz to ${targetId}, got ${path.length}`);
  }
});


