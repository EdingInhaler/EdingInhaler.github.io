/**
 * Grand Theft Terfens — Self-contained pure WebGL 3D Renderer & Math helpers.
 * Zero external dependencies so strict CSP (`script-src 'self'`) is fully preserved.
 *
 * Coordinate convention (right-handed, 1:1 with engine.mjs):
 *   +X = East, +Y = Up, +Z = South (2D world y).
 *   For heading `angle`: forward = (cos(angle), 0, sin(angle)), right = (-sin(angle), 0, cos(angle)).
 */

import { getTileCoordsForWorldRadius, isConvexPolygon, latLngToMercatorPx, triangulatePolygon2D, worldToLatLng } from "./engine.mjs";

export const CAMERA_MODES = ["chase", "hood", "bird"];
export const CAMERA_LABELS = {
  chase: "3D Verfolgung",
  hood: "3D Motorhaube",
  bird: "3D Vogelperspektive"
};

const MAX_GPU_TEXTURES = 160;

/* ==================== Pure 3D Matrix & Projection Math ==================== */

export function mat4Identity(out = new Float32Array(16)) {
  out.fill(0);
  out[0] = 1;
  out[5] = 1;
  out[10] = 1;
  out[15] = 1;
  return out;
}

export function mat4Perspective(fovRad, aspect, near, far, out = new Float32Array(16)) {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1.0 / (near - far);
  out.fill(0);
  out[0] = f / Math.max(0.01, aspect);
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function mat4LookAt(eye, target, up = [0, 1, 0], out = new Float32Array(16)) {
  let fx = eye[0] - target[0];
  let fy = eye[1] - target[1];
  let fz = eye[2] - target[2];
  let fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl; fy /= fl; fz /= fl;

  let sx = up[1] * fz - up[2] * fy;
  let sy = up[2] * fx - up[0] * fz;
  let sz = up[0] * fy - up[1] * fx;
  let sl = Math.hypot(sx, sy, sz);
  if (sl < 1e-6) {
    sx = 1; sy = 0; sz = 0;
  } else {
    sx /= sl; sy /= sl; sz /= sl;
  }

  const ux = fy * sz - fz * sy;
  const uy = fz * sx - fx * sz;
  const uz = fx * sy - fy * sx;

  out[0] = sx; out[4] = sy; out[8] = sz; out[12] = -(sx * eye[0] + sy * eye[1] + sz * eye[2]);
  out[1] = ux; out[5] = uy; out[9] = uz; out[13] = -(ux * eye[0] + uy * eye[1] + uz * eye[2]);
  out[2] = fx; out[6] = fy; out[10] = fz; out[14] = -(fx * eye[0] + fy * eye[1] + fz * eye[2]);
  out[3] = 0;  out[7] = 0;  out[11] = 0;  out[15] = 1;
  return out;
}

export function mat4Multiply(a, b, out = new Float32Array(16)) {
  const res = out === a || out === b ? new Float32Array(16) : out;
  for (let col = 0; col < 4; col += 1) {
    const c = col * 4;
    const b0 = b[c];
    const b1 = b[c + 1];
    const b2 = b[c + 2];
    const b3 = b[c + 3];
    res[c]     = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    res[c + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    res[c + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    res[c + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  if (res !== out) out.set(res);
  return out;
}

/**
 * Build a column-major TRS model matrix aligned to heading `yaw` where:
 *   local +X = (cos(yaw), 0, sin(yaw)) (forward)
 *   local +Y = (0, 1, 0) (up)
 *   local +Z = (-sin(yaw), 0, cos(yaw)) (right)
 */
export function mat4FromHeading(tx, ty, tz, yaw, sx = 1, sy = 1, sz = 1, out = new Float32Array(16)) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  out[0] = c * sx;  out[4] = 0;   out[8]  = -s * sz; out[12] = tx;
  out[1] = 0;       out[5] = sy;  out[9]  = 0;       out[13] = ty;
  out[2] = s * sx;  out[6] = 0;   out[10] = c * sz;  out[14] = tz;
  out[3] = 0;       out[7] = 0;   out[11] = 0;       out[15] = 1;
  return out;
}

export function mat4RotateZ(angle, out = new Float32Array(16)) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  mat4Identity(out);
  out[0] = c;  out[4] = -s;
  out[1] = s;  out[5] = c;
  return out;
}

export function mat4RotateX(angle, out = new Float32Array(16)) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  mat4Identity(out);
  out[5] = c;  out[9] = -s;
  out[6] = s;  out[10] = c;
  return out;
}

export function projectWorldToScreen(wx, wyUp, wz, viewProj, viewW, viewH) {
  const cx = viewProj[0] * wx + viewProj[4] * wyUp + viewProj[8] * wz + viewProj[12];
  const cy = viewProj[1] * wx + viewProj[5] * wyUp + viewProj[9] * wz + viewProj[13];
  const cz = viewProj[2] * wx + viewProj[6] * wyUp + viewProj[10] * wz + viewProj[14];
  const cw = viewProj[3] * wx + viewProj[7] * wyUp + viewProj[11] * wz + viewProj[15];
  if (cw <= 0.05) {
    return { x: -9999, y: -9999, visible: false, depth: cw };
  }
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  const ndcZ = cz / cw;
  return {
    x: (ndcX * 0.5 + 0.5) * viewW,
    y: (0.5 - ndcY * 0.5) * viewH,
    visible: ndcZ >= -1 && ndcZ <= 1 && ndcX >= -1.2 && ndcX <= 1.2 && ndcY >= -1.2 && ndcY <= 1.2,
    depth: cw
  };
}

/* ==================== Color Helper ==================== */

function hexToRgb(hex, fallback = [0.7, 0.7, 0.7]) {
  if (typeof hex !== "string") return fallback;
  const h = hex.replace("#", "").trim();
  if (h.length === 3) {
    return [
      parseInt(h[0] + h[0], 16) / 255,
      parseInt(h[1] + h[1], 16) / 255,
      parseInt(h[2] + h[2], 16) / 255
    ];
  }
  if (h.length === 6) {
    return [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255
    ];
  }
  return fallback;
}

/* ==================== Procedural Static Unit Meshes ==================== */

function buildBoxGeometry() {
  const p = [];
  const n = [];
  const pushFace = (a, b, c, d, norm) => {
    p.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i += 1) n.push(...norm);
  };
  // +Y top
  pushFace([-0.5, 0.5, -0.5], [-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [0, 1, 0]);
  // -Y bottom
  pushFace([-0.5, -0.5, 0.5], [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [0, -1, 0]);
  // +X front
  pushFace([0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [1, 0, 0]);
  // -X back
  pushFace([-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5], [-1, 0, 0]);
  // +Z right
  pushFace([-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5], [0, 0, 1]);
  // -Z left
  pushFace([0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0, 0, -1]);
  return { positions: new Float32Array(p), normals: new Float32Array(n), count: p.length / 3 };
}

function buildRoofPrismGeometry() {
  // Triangular gable roof centered in [-0.5..0.5] X, [0..1] Y, [-0.5..0.5] Z, ridge along X
  const p = [];
  const n = [];
  const addTri = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    p.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i += 1) n.push(nx, ny, nz);
  };
  const addQuad = (a, b, c, d) => { addTri(a, b, c); addTri(a, c, d); };
  // Ridge from (-0.5, 1, 0) to (0.5, 1, 0)
  // +Z slope
  addQuad([-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0], [-0.5, 1, 0]);
  // -Z slope
  addQuad([0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, 0], [0.5, 1, 0]);
  // +X gable
  addTri([0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, 0]);
  // -X gable
  addTri([-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0]);
  // Bottom
  addQuad([-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5]);
  return { positions: new Float32Array(p), normals: new Float32Array(n), count: p.length / 3 };
}

function buildPyramidGeometry() {
  // 4-sided pyramid base [-0.5..0.5] at Y=0, apex at (0, 1, 0)
  const p = [];
  const n = [];
  const addTri = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    p.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i += 1) n.push(nx, ny, nz);
  };
  const top = [0, 1, 0];
  const fl = [-0.5, 0, 0.5];
  const fr = [0.5, 0, 0.5];
  const br = [0.5, 0, -0.5];
  const bl = [-0.5, 0, -0.5];
  addTri(fl, fr, top);
  addTri(fr, br, top);
  addTri(br, bl, top);
  addTri(bl, fl, top);
  addTri(bl, br, fr);
  addTri(bl, fr, fl);
  return { positions: new Float32Array(p), normals: new Float32Array(n), count: p.length / 3 };
}

function buildCylinderGeometry(sides = 12) {
  // Radius 0.5, height 1 (Y from 0 to 1)
  const p = [];
  const n = [];
  const r = 0.5;
  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const x0 = c0 * r, z0 = s0 * r;
    const x1 = c1 * r, z1 = s1 * r;
    // Side quad
    p.push(x0, 0, z0, x0, 1, z0, x1, 1, z1, x0, 0, z0, x1, 1, z1, x1, 0, z1);
    n.push(c0, 0, s0, c0, 0, s0, c1, 0, s1, c0, 0, s0, c1, 0, s1, c1, 0, s1);
    // Top cap
    p.push(0, 1, 0, x0, 1, z0, x1, 1, z1);
    n.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  return { positions: new Float32Array(p), normals: new Float32Array(n), count: p.length / 3 };
}

function buildWedgeGeometry() {
  // Ramp wedge: low end at -X (Y=0), high end at +X (Y=1), width [-0.5..0.5] Z
  const p = [];
  const n = [];
  const addTri = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    p.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i += 1) n.push(nx, ny, nz);
  };
  const addQuad = (a, b, c, d) => { addTri(a, b, c); addTri(a, c, d); };
  // Sloped top
  addQuad([-0.5, 0, 0.5], [0.5, 1, 0.5], [0.5, 1, -0.5], [-0.5, 0, -0.5]);
  // Back wall (+X)
  addQuad([0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, -0.5], [0.5, 1, 0.5]);
  // +Z side
  addTri([-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0.5]);
  // -Z side
  addTri([0.5, 0, -0.5], [-0.5, 0, -0.5], [0.5, 1, -0.5]);
  return { positions: new Float32Array(p), normals: new Float32Array(n), count: p.length / 3 };
}

/* ==================== WebGL Shader Sources ==================== */

const GROUND_VS = `
  attribute vec3 aPos;
  attribute vec2 aUv;
  uniform mat4 uMVP;
  uniform mat4 uModel;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = uModel * vec4(aPos, 1.0);
    vWorldPos = wp.xyz;
    vUv = aUv;
    gl_Position = uMVP * wp;
  }
`;

const GROUND_FS = `
  precision mediump float;
  uniform sampler2D uTex;
  uniform vec3 uTint;
  uniform vec3 uFogColor;
  uniform float uFogStart;
  uniform float uFogEnd;
  uniform vec3 uCamPos;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vec4 tex = texture2D(uTex, vUv);
    vec3 col = tex.rgb * uTint;
    float d = length(vWorldPos.xz - uCamPos.xz);
    float fog = clamp((d - uFogStart) / max(1.0, uFogEnd - uFogStart), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
  }
`;

const SOLID_VS = `
  attribute vec3 aPos;
  attribute vec3 aNorm;
  uniform mat4 uViewProj;
  uniform mat4 uModel;
  varying vec3 vNorm;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = uModel * vec4(aPos, 1.0);
    vWorldPos = wp.xyz;
    vNorm = normalize(mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * aNorm);
    gl_Position = uViewProj * wp;
  }
`;

const SOLID_FS = `
  precision mediump float;
  uniform vec4 uColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uAmbient;
  uniform float uEmissive;
  uniform vec3 uFogColor;
  uniform float uFogStart;
  uniform float uFogEnd;
  uniform vec3 uCamPos;
  varying vec3 vNorm;
  varying vec3 vWorldPos;
  void main() {
    float ndl = max(0.0, dot(normalize(vNorm), normalize(uSunDir)));
    float hemi = 0.5 + 0.5 * normalize(vNorm).y;
    vec3 lit = uColor.rgb * (uAmbient * mix(0.65, 1.15, hemi) + uSunColor * ndl);
    vec3 col = mix(lit, uColor.rgb, uEmissive);
    float d = length(vWorldPos.xz - uCamPos.xz);
    float fog = clamp((d - uFogStart) / max(1.0, uFogEnd - uFogStart), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFogColor, fog), uColor.a);
  }
`;

const ROOF_VS = `
  attribute vec3 aPos;
  attribute vec3 aNorm;
  attribute vec2 aUv;
  uniform mat4 uViewProj;
  varying vec3 vNorm;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vWorldPos = aPos;
    vNorm = aNorm;
    vUv = aUv;
    gl_Position = uViewProj * vec4(aPos, 1.0);
  }
`;

const ROOF_FS = `
  precision mediump float;
  uniform sampler2D uTex;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uAmbient;
  uniform vec3 uFogColor;
  uniform float uFogStart;
  uniform float uFogEnd;
  uniform vec3 uCamPos;
  varying vec3 vNorm;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vec3 tex = texture2D(uTex, vUv).rgb;
    vec3 n = normalize(vNorm);
    float ndl = max(0.0, dot(n, normalize(uSunDir)));
    float hemi = 0.5 + 0.5 * n.y;
    vec3 col = tex * (uAmbient * mix(0.75, 1.15, hemi) + uSunColor * ndl * 0.72);
    float d = length(vWorldPos.xz - uCamPos.xz);
    float fog = clamp((d - uFogStart) / max(1.0, uFogEnd - uFogStart), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
  }
`;

const WALL_VS = `
  attribute vec3 aPos;
  attribute vec3 aNorm;
  attribute vec3 aColor;
  attribute vec2 aWallCoord;
  uniform mat4 uViewProj;
  varying vec3 vNorm;
  varying vec3 vColor;
  varying vec2 vWallCoord;
  varying vec3 vWorldPos;
  void main() {
    vWorldPos = aPos;
    vNorm = aNorm;
    vColor = aColor;
    vWallCoord = aWallCoord;
    gl_Position = uViewProj * vec4(aPos, 1.0);
  }
`;

const WALL_FS = `
  precision mediump float;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uAmbient;
  uniform vec3 uFogColor;
  uniform float uFogStart;
  uniform float uFogEnd;
  uniform vec3 uCamPos;
  uniform float uNightFactor;
  varying vec3 vNorm;
  varying vec3 vColor;
  varying vec2 vWallCoord;
  varying vec3 vWorldPos;
  void main() {
    vec3 baseCol = vColor;
    float u = vWallCoord.x;
    float y = vWallCoord.y;
    float emissive = 0.0;

    // Subtle stucco plaster variation
    float grain = fract(sin(dot(floor(vec2(u * 3.0, y * 3.0)), vec2(12.9898, 78.233))) * 43758.5453);
    baseCol *= (0.96 + grain * 0.07);

    // Stone plinth near ground + mortar line
    if (y < 0.72) {
      baseCol *= 0.66;
    } else if (y < 0.80) {
      baseCol *= 0.56;
    } else if (y > 1.20 && y < 22.0) {
      // Authentic Tyrolean windows with ivory frames, dark sill & center mullions
      float cellU = floor(u / 2.8);
      float cellY = floor((y - 1.05) / 3.0);
      float fu = fract(u / 2.8);
      float fy = fract((y - 1.05) / 3.0);
      if (fu > 0.24 && fu < 0.76 && fy > 0.20 && fy < 0.76) {
        if (fy < 0.25) {
          // Dark timber/stone windowsill
          baseCol = vec3(0.32, 0.27, 0.23);
        } else if (fu < 0.30 || fu > 0.70 || fy < 0.28 || fy > 0.70) {
          // Crisp ivory window frame
          baseCol = vec3(0.95, 0.94, 0.91);
        } else if (abs(fu - 0.50) < 0.024 || abs(fy - 0.49) < 0.024) {
          // Crossbar mullions
          baseCol = vec3(0.94, 0.93, 0.90);
        } else {
          float h = fract(sin(dot(vec2(cellU + vWorldPos.x * 0.03, cellY + vWorldPos.z * 0.03), vec2(12.9898, 78.233))) * 43758.5453);
          if (uNightFactor > 0.2 && h > 0.42) {
            baseCol = vec3(1.0, 0.84, 0.46);
            emissive = uNightFactor * 0.92;
          } else {
            vec3 dayGlass = mix(vec3(0.16, 0.25, 0.34), vec3(0.38, 0.54, 0.68), fy);
            baseCol = mix(dayGlass, vec3(0.08, 0.11, 0.16), uNightFactor);
          }
        }
      }
    }

    vec3 n = normalize(vNorm);
    float ndl = max(0.0, dot(n, normalize(uSunDir)));
    float hemi = 0.5 + 0.5 * n.y;
    vec3 lit = baseCol * (uAmbient * mix(0.68, 1.12, hemi) + uSunColor * ndl * 0.82);
    vec3 col = mix(lit, baseCol, emissive);
    float d = length(vWorldPos.xz - uCamPos.xz);
    float fog = clamp((d - uFogStart) / max(1.0, uFogEnd - uFogStart), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
  }
`;

const ROAD_VS = `
  attribute vec3 aPos;
  attribute vec2 aRoadCoord;
  attribute float aHalfWidth;
  uniform mat4 uViewProj;
  varying vec2 vRoadCoord;
  varying float vHalfWidth;
  varying vec3 vWorldPos;
  void main() {
    vWorldPos = aPos;
    vRoadCoord = aRoadCoord;
    vHalfWidth = aHalfWidth;
    gl_Position = uViewProj * vec4(aPos, 1.0);
  }
`;

const ROAD_FS = `
  precision mediump float;
  uniform vec3 uSunColor;
  uniform vec3 uAmbient;
  uniform vec3 uFogColor;
  uniform float uFogStart;
  uniform float uFogEnd;
  uniform vec3 uCamPos;
  uniform float uNightFactor;
  varying vec2 vRoadCoord;
  varying float vHalfWidth;
  varying vec3 vWorldPos;
  void main() {
    float grain = fract(sin(dot(floor(vWorldPos.xz * 2.5), vec2(12.9898, 78.233))) * 43758.5453);
    vec3 baseCol = vec3(0.20, 0.21, 0.23) + (grain - 0.5) * 0.03;
    float absCross = abs(vRoadCoord.y);
    if (absCross > 0.86) {
      baseCol = vec3(0.48, 0.50, 0.52);
    } else if (vHalfWidth >= 3.0 && absCross < 0.055 && fract(vRoadCoord.x / 7.0) < 0.45) {
      baseCol = mix(vec3(0.88, 0.90, 0.92), vec3(0.62, 0.65, 0.68), uNightFactor * 0.4);
    }
    vec3 col = baseCol * (uAmbient * 0.95 + uSunColor * 0.35);
    float d = length(vWorldPos.xz - uCamPos.xz);
    float fog = clamp((d - uFogStart) / max(1.0, uFogEnd - uFogStart), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
  }
`;


function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error(`WebGL shader error: ${info}`);
  }
  return s;
}

function createProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`WebGL program link error: ${info}`);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return prog;
}

/* ==================== WebGL 3D Renderer ==================== */

export function createWebGLRenderer(canvas) {
  if (!canvas || typeof canvas.getContext !== "function") return null;
  let gl = null;
  try {
    gl = canvas.getContext("webgl", { antialias: true, alpha: false, powerPreference: "high-performance" })
      || canvas.getContext("experimental-webgl", { antialias: true, alpha: false });
  } catch {
    return null;
  }
  if (!gl) return null;

  let groundProg;
  let solidProg;
  let roofProg;
  let wallProg;
  let roadProg;
  try {
    groundProg = createProgram(gl, GROUND_VS, GROUND_FS);
    solidProg = createProgram(gl, SOLID_VS, SOLID_FS);
    roofProg = createProgram(gl, ROOF_VS, ROOF_FS);
    wallProg = createProgram(gl, WALL_VS, WALL_FS);
    roadProg = createProgram(gl, ROAD_VS, ROAD_FS);
  } catch {
    return null;
  }

  const gLoc = {
    aPos: gl.getAttribLocation(groundProg, "aPos"),
    aUv: gl.getAttribLocation(groundProg, "aUv"),
    uMVP: gl.getUniformLocation(groundProg, "uMVP"),
    uModel: gl.getUniformLocation(groundProg, "uModel"),
    uTex: gl.getUniformLocation(groundProg, "uTex"),
    uTint: gl.getUniformLocation(groundProg, "uTint"),
    uFogColor: gl.getUniformLocation(groundProg, "uFogColor"),
    uFogStart: gl.getUniformLocation(groundProg, "uFogStart"),
    uFogEnd: gl.getUniformLocation(groundProg, "uFogEnd"),
    uCamPos: gl.getUniformLocation(groundProg, "uCamPos")
  };

  const sLoc = {
    aPos: gl.getAttribLocation(solidProg, "aPos"),
    aNorm: gl.getAttribLocation(solidProg, "aNorm"),
    uViewProj: gl.getUniformLocation(solidProg, "uViewProj"),
    uModel: gl.getUniformLocation(solidProg, "uModel"),
    uColor: gl.getUniformLocation(solidProg, "uColor"),
    uSunDir: gl.getUniformLocation(solidProg, "uSunDir"),
    uSunColor: gl.getUniformLocation(solidProg, "uSunColor"),
    uAmbient: gl.getUniformLocation(solidProg, "uAmbient"),
    uEmissive: gl.getUniformLocation(solidProg, "uEmissive"),
    uFogColor: gl.getUniformLocation(solidProg, "uFogColor"),
    uFogStart: gl.getUniformLocation(solidProg, "uFogStart"),
    uFogEnd: gl.getUniformLocation(solidProg, "uFogEnd"),
    uCamPos: gl.getUniformLocation(solidProg, "uCamPos")
  };

  const rLoc = {
    aPos: gl.getAttribLocation(roofProg, "aPos"),
    aNorm: gl.getAttribLocation(roofProg, "aNorm"),
    aUv: gl.getAttribLocation(roofProg, "aUv"),
    uViewProj: gl.getUniformLocation(roofProg, "uViewProj"),
    uTex: gl.getUniformLocation(roofProg, "uTex"),
    uSunDir: gl.getUniformLocation(roofProg, "uSunDir"),
    uSunColor: gl.getUniformLocation(roofProg, "uSunColor"),
    uAmbient: gl.getUniformLocation(roofProg, "uAmbient"),
    uFogColor: gl.getUniformLocation(roofProg, "uFogColor"),
    uFogStart: gl.getUniformLocation(roofProg, "uFogStart"),
    uFogEnd: gl.getUniformLocation(roofProg, "uFogEnd"),
    uCamPos: gl.getUniformLocation(roofProg, "uCamPos")
  };

  const wLoc = {
    aPos: gl.getAttribLocation(wallProg, "aPos"),
    aNorm: gl.getAttribLocation(wallProg, "aNorm"),
    aColor: gl.getAttribLocation(wallProg, "aColor"),
    aWallCoord: gl.getAttribLocation(wallProg, "aWallCoord"),
    uViewProj: gl.getUniformLocation(wallProg, "uViewProj"),
    uSunDir: gl.getUniformLocation(wallProg, "uSunDir"),
    uSunColor: gl.getUniformLocation(wallProg, "uSunColor"),
    uAmbient: gl.getUniformLocation(wallProg, "uAmbient"),
    uFogColor: gl.getUniformLocation(wallProg, "uFogColor"),
    uFogStart: gl.getUniformLocation(wallProg, "uFogStart"),
    uFogEnd: gl.getUniformLocation(wallProg, "uFogEnd"),
    uCamPos: gl.getUniformLocation(wallProg, "uCamPos"),
    uNightFactor: gl.getUniformLocation(wallProg, "uNightFactor")
  };

  const rdLoc = {
    aPos: gl.getAttribLocation(roadProg, "aPos"),
    aRoadCoord: gl.getAttribLocation(roadProg, "aRoadCoord"),
    aHalfWidth: gl.getAttribLocation(roadProg, "aHalfWidth"),
    uViewProj: gl.getUniformLocation(roadProg, "uViewProj"),
    uSunColor: gl.getUniformLocation(roadProg, "uSunColor"),
    uAmbient: gl.getUniformLocation(roadProg, "uAmbient"),
    uFogColor: gl.getUniformLocation(roadProg, "uFogColor"),
    uFogStart: gl.getUniformLocation(roadProg, "uFogStart"),
    uFogEnd: gl.getUniformLocation(roadProg, "uFogEnd"),
    uCamPos: gl.getUniformLocation(roadProg, "uCamPos"),
    uNightFactor: gl.getUniformLocation(roadProg, "uNightFactor")
  };

  const STYLE_WALL_RGB = [
    [0.92, 0.89, 0.83], // 0: Tyrolean stucco
    [0.82, 0.74, 0.62], // 1: farmhouse stucco/timber
    [0.95, 0.94, 0.92], // 2: firehouse/public
    [0.80, 0.82, 0.84], // 3: industrial/commercial
    [0.95, 0.92, 0.86], // 4: church ivory
    [0.78, 0.75, 0.70]  // 5: garage/shed
  ];

  // Static per-Zoom-17-tile GPU VBO cache for all real Terfens buildings
  const tileMeshCache = new Map();
  const buildTileBuildingBatch = (tx, ty, buildings, skipLm) => {
    const wPos = [], wNorm = [], wCol = [], wCoord = [];
    const rPos = [], rNorm = [], rUv = [];

    const uvForWorld = (wx, wz) => {
      const ll = worldToLatLng(wx, wz);
      const px = latLngToMercatorPx(ll.lat, ll.lng, 17);
      const u = Math.max(0.004, Math.min(0.996, (px.px - tx * 256) / 256));
      const v = Math.max(0.004, Math.min(0.996, (px.py - ty * 256) / 256));
      return [u, v];
    };

    for (let bi = 0; bi < buildings.length; bi += 1) {
      const b = buildings[bi];
      if (skipLm && Math.hypot(b.cx - skipLm.x, b.cy - skipLm.y) < 14) continue;
      const pts = b.pts;
      const n = pts.length;
      if (n < 3) continue;
      const h = b.h;
      const rh = b.rh;
      const col = STYLE_WALL_RGB[b.style] || STYLE_WALL_RGB[0];
      const roofPeakY = h + rh;
      const cUv = uvForWorld(b.cx, b.cy);

      const isConvex = isConvexPolygon(pts);
      const flatRoofY = h + Math.min(0.45, rh * 0.2);

      let uAccum = 0;
      for (let i = 0; i < n; i += 1) {
        const p0 = pts[i];
        const p1 = pts[(i + 1) % n];
        const dx = p1[0] - p0[0];
        const dy = p1[1] - p0[1];
        const len = Math.hypot(dx, dy);
        if (len < 0.05) continue;

        // Outward normal for CCW polygon in (+X East, +Y South)
        const nx = dy / len;
        const nz = -dx / len;

        // Wall quad (2 triangles)
        wPos.push(
          p0[0], 0, p0[1],
          p1[0], 0, p1[1],
          p1[0], h, p1[1],
          p0[0], 0, p0[1],
          p1[0], h, p1[1],
          p0[0], h, p0[1]
        );
        for (let k = 0; k < 6; k += 1) {
          wNorm.push(nx, 0, nz);
          wCol.push(col[0], col[1], col[2]);
        }
        wCoord.push(
          uAccum, 0,
          uAccum + len, 0,
          uAccum + len, h,
          uAccum, 0,
          uAccum + len, h,
          uAccum, h
        );
        uAccum += len;

        if (isConvex) {
          // Hipped / pitched roof triangle fan mapped to REAL Basemap.at 30cm satellite photo!
          const uv0 = uvForWorld(p0[0], p0[1]);
          const uv1 = uvForWorld(p1[0], p1[1]);
          let rnx = 0, rny = 1, rnz = 0;
          if (rh > 0.1) {
            const e1x = p1[0] - p0[0], e1y = 0, e1z = p1[1] - p0[1];
            const e2x = b.cx - p0[0], e2y = rh, e2z = b.cy - p0[1];
            rnx = e1y * e2z - e1z * e2y;
            rny = e1z * e2x - e1x * e2z;
            rnz = e1x * e2y - e1y * e2x;
            if (rny < 0) { rnx = -rnx; rny = -rny; rnz = -rnz; }
            const rl = Math.hypot(rnx, rny, rnz) || 1;
            rnx /= rl; rny /= rl; rnz /= rl;
          }
          rPos.push(p0[0], h, p0[1], p1[0], h, p1[1], b.cx, roofPeakY, b.cy);
          rNorm.push(rnx, rny, rnz, rnx, rny, rnz, rnx, rny, rnz);
          rUv.push(uv0[0], uv0[1], uv1[0], uv1[1], cUv[0], cUv[1]);
        }
      }

      if (!isConvex) {
        // Ear-clipped interior roof strictly inside L/U-shaped building polygons
        const tris = triangulatePolygon2D(pts);
        for (let t = 0; t < tris.length; t += 1) {
          const a = pts[tris[t][0]];
          const bPt = pts[tris[t][1]];
          const c = pts[tris[t][2]];
          const uvA = uvForWorld(a[0], a[1]);
          const uvB = uvForWorld(bPt[0], bPt[1]);
          const uvC = uvForWorld(c[0], c[1]);
          rPos.push(a[0], flatRoofY, a[1], bPt[0], flatRoofY, bPt[1], c[0], flatRoofY, c[1]);
          rNorm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
          rUv.push(uvA[0], uvA[1], uvB[0], uvB[1], uvC[0], uvC[1]);
        }
        // Close subtle lip around perimeter from h to flatRoofY so roof never floats
        if (flatRoofY > h + 0.02) {
          for (let i = 0; i < n; i += 1) {
            const p0 = pts[i];
            const p1 = pts[(i + 1) % n];
            const dx = p1[0] - p0[0];
            const dy = p1[1] - p0[1];
            const len = Math.hypot(dx, dy);
            if (len < 0.05) continue;
            const nx = dy / len;
            const nz = -dx / len;
            wPos.push(
              p0[0], h, p0[1],
              p1[0], h, p1[1],
              p1[0], flatRoofY, p1[1],
              p0[0], h, p0[1],
              p1[0], flatRoofY, p1[1],
              p0[0], flatRoofY, p0[1]
            );
            for (let k = 0; k < 6; k += 1) {
              wNorm.push(nx, 0, nz);
              wCol.push(col[0] * 0.85, col[1] * 0.85, col[2] * 0.85);
            }
            wCoord.push(0, h, len, h, len, flatRoofY, 0, h, len, flatRoofY, 0, flatRoofY);
          }
        }
      }
    }

    const mkBuf = (arr) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      return buf;
    };

    const batch = {
      wallCount: wPos.length / 3,
      roofCount: rPos.length / 3,
      wPos: wPos.length ? mkBuf(wPos) : null,
      wNorm: wNorm.length ? mkBuf(wNorm) : null,
      wCol: wCol.length ? mkBuf(wCol) : null,
      wCoord: wCoord.length ? mkBuf(wCoord) : null,
      rPos: rPos.length ? mkBuf(rPos) : null,
      rNorm: rNorm.length ? mkBuf(rNorm) : null,
      rUv: rUv.length ? mkBuf(rUv) : null
    };
    return batch;
  };

  // Static GPU VBO cache for all real Terfens vector asphalt roads + seamless junction caps
  let roadMeshCache = null;
  let roadMeshSource = null;
  const ensureRoadMesh = (roadGrid) => {
    if (!roadGrid || !roadGrid.segments || roadGrid.segments.length === 0) return null;
    if (roadMeshCache && roadMeshSource === roadGrid) return roadMeshCache;
    if (roadMeshCache) {
      if (roadMeshCache.posBuf) gl.deleteBuffer(roadMeshCache.posBuf);
      if (roadMeshCache.coordBuf) gl.deleteBuffer(roadMeshCache.coordBuf);
      if (roadMeshCache.hwBuf) gl.deleteBuffer(roadMeshCache.hwBuf);
    }

    const rPos = [];
    const rCoord = [];
    const rHw = [];
    const segs = roadGrid.segments;
    const capSeen = new Set();

    const pushCap = (cx, cz, hw) => {
      const k = `${Math.round(cx * 2)},${Math.round(cz * 2)},${Math.round(hw * 2)}`;
      if (capSeen.has(k)) return;
      capSeen.add(k);
      const y = 0.032;
      const sides = 6;
      for (let s = 0; s < sides; s += 1) {
        const a0 = (s / sides) * Math.PI * 2;
        const a1 = ((s + 1) / sides) * Math.PI * 2;
        rPos.push(
          cx, y, cz,
          cx + Math.cos(a0) * hw, y, cz + Math.sin(a0) * hw,
          cx + Math.cos(a1) * hw, y, cz + Math.sin(a1) * hw
        );
        rCoord.push(0, 0, 0, 0.9, 0, 0.9);
        rHw.push(hw, hw, hw);
      }
    };

    let alongAcc = 0;
    for (let i = 0; i < segs.length; i += 1) {
      const s = segs[i];
      const dx = s.x2 - s.x1;
      const dz = s.y2 - s.y1;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) continue;
      const hw = Math.max(2.2, Math.min(8.5, s.hw || 4.2));
      const nx = -dz / len;
      const nz = dx / len;
      const y = 0.036;

      const x1L = s.x1 + nx * hw, z1L = s.y1 + nz * hw;
      const x1R = s.x1 - nx * hw, z1R = s.y1 - nz * hw;
      const x2L = s.x2 + nx * hw, z2L = s.y2 + nz * hw;
      const x2R = s.x2 - nx * hw, z2R = s.y2 - nz * hw;

      const u0 = alongAcc;
      const u1 = alongAcc + len;
      alongAcc = (alongAcc + len) % 700;

      rPos.push(
        x1L, y, z1L,
        x1R, y, z1R,
        x2R, y, z2R,
        x1L, y, z1L,
        x2R, y, z2R,
        x2L, y, z2L
      );
      rCoord.push(
        u0, 1,
        u0, -1,
        u1, -1,
        u0, 1,
        u1, -1,
        u1, 1
      );
      for (let k = 0; k < 6; k += 1) rHw.push(hw);

      pushCap(s.x1, s.y1, hw);
      pushCap(s.x2, s.y2, hw);
    }

    const mkBuf = (arr) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      return buf;
    };

    roadMeshSource = roadGrid;
    roadMeshCache = {
      count: rPos.length / 3,
      posBuf: rPos.length ? mkBuf(rPos) : null,
      coordBuf: rCoord.length ? mkBuf(rCoord) : null,
      hwBuf: rHw.length ? mkBuf(rHw) : null
    };
    return roadMeshCache;
  };

  const uploadMesh = (geo) => {
    const posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, geo.positions, gl.STATIC_DRAW);
    const normBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
    gl.bufferData(gl.ARRAY_BUFFER, geo.normals, gl.STATIC_DRAW);
    return { posBuf, normBuf, count: geo.count };
  };

  const meshes = {
    box: uploadMesh(buildBoxGeometry()),
    roof: uploadMesh(buildRoofPrismGeometry()),
    pyramid: uploadMesh(buildPyramidGeometry()),
    cylinder: uploadMesh(buildCylinderGeometry(12)),
    wedge: uploadMesh(buildWedgeGeometry())
  };

  // Unit XZ ground quad from (0,0,0) to (1,0,1)
  const gPosBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, gPosBuf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0]),
    gl.STATIC_DRAW
  );
  const gUvBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, gUvBuf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0]),
    gl.STATIC_DRAW
  );

  // Optional anisotropic filtering so 3D OSM roads stay sharp at grazing angles
  const anisoExt = gl.getExtension("EXT_texture_filter_anisotropic")
    || gl.getExtension("WEBKIT_EXT_TEXTURE_FILTER_ANISOTROPIC")
    || gl.getExtension("MOZ_EXT_TEXTURE_FILTER_ANISOTROPIC");
  const maxAniso = anisoExt ? Math.min(8, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1) : 1;

  // GPU texture cache keyed by Image element
  const texCache = new Map();
  const getTileTexture = (entry) => {
    if (!entry || !entry.loaded || !entry.img) return null;
    const key = entry.img.src;
    const existing = texCache.get(key);
    if (existing) {
      texCache.delete(key);
      texCache.set(key, existing);
      return existing;
    }
    if (texCache.size >= MAX_GPU_TEXTURES) {
      const oldestKey = texCache.keys().next().value;
      const oldestTex = texCache.get(oldestKey);
      if (oldestTex) gl.deleteTexture(oldestTex);
      texCache.delete(oldestKey);
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    try {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, entry.img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      if (anisoExt && maxAniso > 1) {
        gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
      }
    } catch {
      gl.deleteTexture(tex);
      return null;
    }
    texCache.set(key, tex);
    return tex;
  };

  // Reusable scratch matrices
  const projMat = new Float32Array(16);
  const viewMat = new Float32Array(16);
  const viewProj = new Float32Array(16);
  const modelMat = new Float32Array(16);
  const parentMat = new Float32Array(16);
  const tmpA = new Float32Array(16);
  const tmpB = new Float32Array(16);

  let activeMesh = null;
  const bindSolidMesh = (mesh) => {
    if (activeMesh === mesh) return;
    activeMesh = mesh;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuf);
    gl.vertexAttribPointer(sLoc.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(sLoc.aPos);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normBuf);
    gl.vertexAttribPointer(sLoc.aNorm, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(sLoc.aNorm);
  };

  const drawSolid = (mesh, mat, rgb, alpha = 1, emissive = 0) => {
    bindSolidMesh(mesh);
    gl.uniformMatrix4fv(sLoc.uModel, false, mat);
    gl.uniform4f(sLoc.uColor, rgb[0], rgb[1], rgb[2], alpha);
    gl.uniform1f(sLoc.uEmissive, emissive);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  };

  const drawBox = (tx, ty, tz, yaw, sx, sy, sz, rgb, alpha = 1, emissive = 0) => {
    mat4FromHeading(tx, ty, tz, yaw, sx, sy, sz, modelMat);
    drawSolid(meshes.box, modelMat, rgb, alpha, emissive);
  };

  const drawLocalPart = (parentMat, mesh, lx, ly, lz, sx, sy, sz, rgb, alpha = 1, emissive = 0, steerYaw = 0, tiltZ = 0) => {
    mat4FromHeading(lx, ly, lz, steerYaw, sx, sy, sz, tmpA);
    if (tiltZ !== 0) {
      mat4RotateZ(tiltZ, tmpB);
      mat4Multiply(tmpA, tmpB, tmpA);
    }
    mat4Multiply(parentMat, tmpA, modelMat);
    drawSolid(mesh, modelMat, rgb, alpha, emissive);
  };

  const drawLandmark3D = (lm, isNight, isDusk, simTime, hasRealBuildings = false) => {
    const winEmit = isNight ? 0.85 : isDusk ? 0.45 : 0;
    const winCol = isNight || isDusk ? [1.0, 0.86, 0.52] : [0.22, 0.34, 0.46];
    const baseWall = [0.91, 0.89, 0.84];
    const redRoof = [0.72, 0.25, 0.20];
    const x = lm.x;
    const z = lm.y;

    if (lm.id === "kirche" || lm.id === "marialarch" || lm.id === "vomperbach") {
      if (!hasRealBuildings) {
        const roofCol = lm.id === "marialarch" ? [0.24, 0.46, 0.39] : redRoof;
        drawBox(x, 3.2, z, 0, 12, 6.4, 7.5, baseWall);
        mat4FromHeading(x, 6.4, z, 0, 12.8, 3.2, 8.3, modelMat);
        drawSolid(meshes.roof, modelMat, roofCol);
      }
      // Iconic tall church tower & pointed spire rising above real footprint
      drawBox(x - 4.2, 8.0, z, 0, 3.6, 16, 3.6, baseWall);
      mat4FromHeading(x - 4.2, 16, z, 0, 4.2, 9.0, 4.2, modelMat);
      drawSolid(meshes.pyramid, modelMat, lm.id === "vomperbach" ? [0.22, 0.36, 0.48] : [0.28, 0.52, 0.42]);
      return;
    }

    if (lm.id === "feuerwehr" || lm.id === "ff_vomperbach") {
      if (!hasRealBuildings) {
        drawBox(x, 2.8, z, 0, 13.5, 5.6, 8.5, [0.93, 0.93, 0.92]);
        drawBox(x, 5.3, z, 0, 14, 0.9, 9.0, [0.80, 0.16, 0.14]);
        drawBox(x, 0.65, z, 0, 13.8, 1.3, 8.8, [0.80, 0.16, 0.14]);
        for (let i = -1; i <= 1; i += 1) {
          drawBox(x + i * 3.8, 1.9, z + 4.32, 0, 2.8, 3.5, 0.22, [0.16, 0.20, 0.24]);
        }
      }
      // Iconic red hose tower + flashing beacon
      drawBox(x + 4.5, 6.5, z - 2.0, 0, 2.8, 13.0, 2.8, [0.82, 0.18, 0.16]);
      const flash = Math.floor(simTime * 4) % 2 === 0;
      mat4FromHeading(x + 4.5, 13.1, z - 2.0, 0, 1.25, 0.9, 1.25, modelMat);
      drawSolid(meshes.cylinder, modelMat, flash ? [1.0, 0.18, 0.15] : [0.18, 0.45, 1.0], 1, 0.95);
      return;
    }

    if (lm.id === "hausamkopf") {
      // Literally an upside-down 3D house (inverted red roof touching ground + tilted cream walls above)
      const parent = mat4FromHeading(x, 0, z, 0.25, 1, 1, 1, parentMat);
      mat4FromHeading(0, 3.2, 0, 0, 9.8, 3.2, 7.6, tmpB);
      const rot = mat4RotateZ(Math.PI, tmpA);
      mat4Multiply(tmpB, rot, modelMat);
      mat4Multiply(parent, modelMat, modelMat);
      drawSolid(meshes.roof, modelMat, [0.78, 0.22, 0.18]);
      drawLocalPart(parent, meshes.box, 0, 5.7, 0, 9.0, 5.0, 6.8, [0.95, 0.91, 0.78], 1, 0, 0, 0.09);
      drawLocalPart(parent, meshes.box, 0, 5.8, 3.45, 1.6, 1.5, 0.22, winCol, 1, Math.max(0.25, winEmit), 0, 0.09);
      drawLocalPart(parent, meshes.box, -2.6, 5.5, 3.45, 1.4, 1.4, 0.22, winCol, 1, Math.max(0.25, winEmit), 0, 0.09);
      return;
    }

    if (lm.id === "garage") {
      if (!hasRealBuildings) {
        drawBox(x, 2.7, z, 0, 12.5, 5.4, 8.2, [0.35, 0.40, 0.46]);
        drawBox(x, 5.55, z, 0, 13.0, 0.55, 8.8, [0.92, 0.68, 0.22]);
        drawBox(x - 2.6, 1.85, z + 4.18, 0, 3.6, 3.6, 0.2, [0.12, 0.15, 0.18]);
        drawBox(x + 2.6, 1.85, z + 4.18, 0, 3.6, 3.6, 0.2, [0.12, 0.15, 0.18]);
      }
      return;
    }

    if (lm.id === "bhf_terfens" || lm.id === "bhf_pill") {
      // ÖBB S4 platform canopy
      drawBox(x, 0.45, z, 0, 18, 0.9, 5.2, [0.62, 0.65, 0.68]);
      drawBox(x, 3.9, z, 0, 17, 0.4, 4.6, [0.16, 0.34, 0.56]);
      drawBox(x - 6, 2.1, z, 0, 0.45, 3.4, 0.45, [0.22, 0.26, 0.32]);
      drawBox(x, 2.1, z, 0, 0.45, 3.4, 0.45, [0.22, 0.26, 0.32]);
      drawBox(x + 6, 2.1, z, 0, 0.45, 3.4, 0.45, [0.22, 0.26, 0.32]);
      drawBox(x, 4.2, z, 0, 5.2, 0.65, 0.5, [0.92, 0.95, 0.98], 1, winEmit * 0.7);
      return;
    }

    if (lm.id === "weisslahn") {
      // Wooden lakeside pier extending into the lake
      drawBox(x, 0.28, z + 6.5, 0, 4.2, 0.32, 9.0, [0.56, 0.42, 0.26]);
      return;
    }

    if (hasRealBuildings) return;

    if (lm.id === "umlberg") {
      drawBox(x, 2.4, z, 0, 10, 4.8, 7.2, [0.54, 0.36, 0.22]);
      mat4FromHeading(x, 4.8, z, 0, 11.4, 2.6, 8.6, modelMat);
      drawSolid(meshes.roof, modelMat, [0.28, 0.22, 0.18]);
      drawBox(x, 2.6, z + 3.68, 0, 1.8, 1.3, 0.18, winCol, 1, winEmit);
      return;
    }

    const wallCol = lm.id === "volksschule" ? [0.93, 0.86, 0.72] : baseWall;
    const roofCol = lm.id === "volksschule" ? [0.48, 0.26, 0.14] : [0.22, 0.48, 0.36];
    drawBox(x, 3.3, z, 0, 13.0, 6.6, 8.4, wallCol);
    mat4FromHeading(x, 6.6, z, 0, 14.0, 3.1, 9.4, modelMat);
    drawSolid(meshes.roof, modelMat, roofCol);
    for (let i = -2; i <= 2; i += 1) {
      drawBox(x + i * 2.2, 4.2, z + 4.28, 0, 1.1, 1.3, 0.18, winCol, 1, winEmit);
      drawBox(x + i * 2.2, 1.9, z + 4.28, 0, 1.1, 1.3, 0.18, winCol, 1, winEmit);
    }
  };

  const drawVehicle3D = (v, isNight, isDusk, simTime) => {
    const def = v.def;
    const L = def.lengthM;
    const W = def.widthM;
    const bodyCol = v.burning ? [0.25, 0.12, 0.12] : hexToRgb(v.color, [0.15, 0.65, 0.48]);
    const accentCol = hexToRgb(def.accent, [0.92, 0.94, 0.95]);
    const darkCol = [0.09, 0.11, 0.13];
    const glassCol = [0.12, 0.20, 0.28];
    const liftY = v.z || 0;
    const parent = mat4FromHeading(v.x, liftY, v.y, v.angle, 1, 1, 1, parentMat);
    const steerYaw = (v.steerAngle || 0) * 0.45;
    const wheelR = v.typeId === "traktor" ? 0.56 : v.typeId === "moped" ? 0.34 : 0.40;
    const wheelW = v.typeId === "moped" ? 0.20 : 0.32;

    // 4 wheels (front pair visually steered)
    if (v.typeId === "moped") {
      drawLocalPart(parent, meshes.box, L * 0.32, wheelR, 0, wheelR * 1.9, wheelR * 1.9, wheelW, darkCol, 1, 0, steerYaw);
      drawLocalPart(parent, meshes.box, -L * 0.32, wheelR, 0, wheelR * 1.9, wheelR * 1.9, wheelW, darkCol);
      drawLocalPart(parent, meshes.box, 0, 0.72, 0, L * 0.78, 0.38, W * 0.55, bodyCol);
      drawLocalPart(parent, meshes.box, L * 0.25, 1.12, 0, 0.18, 0.48, W * 0.95, darkCol, 1, 0, steerYaw);
      drawLocalPart(parent, meshes.box, -L * 0.12, 1.05, 0, L * 0.42, 0.18, W * 0.48, darkCol);
      return;
    }

    const rearScale = v.typeId === "traktor" ? 1.38 : 1.0;
    drawLocalPart(parent, meshes.box, L * 0.30, wheelR, W * 0.46, wheelR * 1.8, wheelR * 1.8, wheelW, darkCol, 1, 0, steerYaw);
    drawLocalPart(parent, meshes.box, L * 0.30, wheelR, -W * 0.46, wheelR * 1.8, wheelR * 1.8, wheelW, darkCol, 1, 0, steerYaw);
    drawLocalPart(parent, meshes.box, -L * 0.30, wheelR * rearScale, W * 0.48, wheelR * 1.8 * rearScale, wheelR * 1.8 * rearScale, wheelW * 1.15, darkCol);
    drawLocalPart(parent, meshes.box, -L * 0.30, wheelR * rearScale, -W * 0.48, wheelR * 1.8 * rearScale, wheelR * 1.8 * rearScale, wheelW * 1.15, darkCol);

    if (v.typeId === "feuerwehr") {
      // FF Terfens RLF fire truck
      drawLocalPart(parent, meshes.box, 0, 1.15, 0, L, 1.55, W, bodyCol);
      drawLocalPart(parent, meshes.box, L * 0.28, 2.25, 0, L * 0.38, 1.05, W * 0.95, bodyCol);
      drawLocalPart(parent, meshes.box, L * 0.47, 2.28, 0, 0.16, 0.65, W * 0.82, glassCol);
      drawLocalPart(parent, meshes.box, -L * 0.15, 2.02, 0, L * 0.56, 0.22, W * 0.34, [0.88, 0.90, 0.92]);
      drawLocalPart(parent, meshes.box, 0, 1.05, W * 0.505, L * 0.92, 0.22, 0.06, accentCol);
      drawLocalPart(parent, meshes.box, 0, 1.05, -W * 0.505, L * 0.92, 0.22, 0.06, accentCol);
    } else if (v.typeId === "vvtbus") {
      drawLocalPart(parent, meshes.box, 0, 1.48, 0, L, 2.35, W, bodyCol);
      drawLocalPart(parent, meshes.box, 0, 1.85, W * 0.505, L * 0.88, 0.82, 0.08, glassCol);
      drawLocalPart(parent, meshes.box, 0, 1.85, -W * 0.505, L * 0.88, 0.82, 0.08, glassCol);
      drawLocalPart(parent, meshes.box, L * 0.505, 1.75, 0, 0.08, 1.1, W * 0.88, glassCol);
      drawLocalPart(parent, meshes.box, 0, 2.72, 0, L * 0.9, 0.18, W * 0.72, accentCol);
    } else if (v.typeId === "besilkw") {
      // Truck cab + white cargo box
      drawLocalPart(parent, meshes.box, L * 0.34, 1.38, 0, L * 0.26, 2.0, W * 0.94, bodyCol);
      drawLocalPart(parent, meshes.box, L * 0.48, 1.75, 0, 0.08, 0.68, W * 0.82, glassCol);
      drawLocalPart(parent, meshes.box, -L * 0.12, 1.82, 0, L * 0.70, 2.65, W, accentCol);
      drawLocalPart(parent, meshes.box, -L * 0.12, 1.82, W * 0.505, L * 0.56, 0.55, 0.06, bodyCol);
      drawLocalPart(parent, meshes.box, -L * 0.12, 1.82, -W * 0.505, L * 0.56, 0.55, 0.06, bodyCol);
    } else if (v.typeId === "traktor") {
      drawLocalPart(parent, meshes.box, L * 0.16, 1.05, 0, L * 0.56, 0.88, W * 0.56, bodyCol);
      drawLocalPart(parent, meshes.box, -L * 0.18, 1.75, 0, L * 0.44, 1.48, W * 0.68, [0.92, 0.92, 0.90]);
      drawLocalPart(parent, meshes.box, -L * 0.18, 1.82, 0, L * 0.38, 0.95, W * 0.72, glassCol);
      drawLocalPart(parent, meshes.box, L * 0.26, 1.85, W * 0.28, 0.14, 1.15, 0.14, darkCol);
    } else if (v.typeId === "buggy") {
      drawLocalPart(parent, meshes.box, 0, 0.68, 0, L, 0.58, W, bodyCol);
      drawLocalPart(parent, meshes.box, -0.1, 1.25, 0, L * 0.52, 0.62, W * 0.78, darkCol);
      drawLocalPart(parent, meshes.box, -L * 0.44, 1.15, 0, 0.28, 0.22, W * 0.88, accentCol);
    } else {
      // Sport car / Polizei sedan
      drawLocalPart(parent, meshes.box, 0, 0.72, 0, L, 0.68, W, bodyCol);
      drawLocalPart(parent, meshes.box, -L * 0.06, 1.26, 0, L * 0.54, 0.54, W * 0.84, bodyCol);
      drawLocalPart(parent, meshes.box, -L * 0.06, 1.27, 0, L * 0.46, 0.42, W * 0.87, glassCol);
      if (v.typeId === "sport") {
        drawLocalPart(parent, meshes.box, 0, 1.07, 0, L * 0.94, 0.04, W * 0.2, accentCol);
        drawLocalPart(parent, meshes.box, -L * 0.44, 1.22, 0, 0.36, 0.12, W * 0.92, darkCol);
      }
      if (v.typeId === "polizei") {
        drawLocalPart(parent, meshes.box, L * 0.24, 1.07, 0, L * 0.25, 0.06, W * 0.85, accentCol);
      }
    }

    // Headlights & Taillights
    const headEmit = isNight ? 1.0 : isDusk ? 0.75 : 0.45;
    drawLocalPart(parent, meshes.box, L * 0.50, 0.72, W * 0.32, 0.12, 0.20, 0.34, [1.0, 0.96, 0.72], 1, headEmit);
    drawLocalPart(parent, meshes.box, L * 0.50, 0.72, -W * 0.32, 0.12, 0.20, 0.34, [1.0, 0.96, 0.72], 1, headEmit);
    drawLocalPart(parent, meshes.box, -L * 0.50, 0.72, W * 0.32, 0.12, 0.18, 0.34, [0.95, 0.16, 0.16], 1, 0.85);
    drawLocalPart(parent, meshes.box, -L * 0.50, 0.72, -W * 0.32, 0.12, 0.18, 0.34, [0.95, 0.16, 0.16], 1, 0.85);

    // Siren lightbar
    if (def.hasSiren && (v.sirenOn || v.isPlayer)) {
      const flash = Math.floor(simTime * 8) % 2 === 0;
      const barY = v.typeId === "feuerwehr" ? 2.86 : 1.62;
      const barX = v.typeId === "feuerwehr" ? L * 0.28 : -L * 0.04;
      drawLocalPart(parent, meshes.box, barX, barY, -0.32, 0.34, 0.22, 0.48, flash ? [0.22, 0.52, 1.0] : [0.98, 0.2, 0.2], 1, 1.0);
      drawLocalPart(parent, meshes.box, barX, barY, 0.32, 0.34, 0.22, 0.48, flash ? [0.98, 0.2, 0.2] : [0.22, 0.52, 1.0], 1, 1.0);
    }
  };

  const drawVehicleShadowAndBeam = (v, isNight, isDusk) => {
    const def = v.def;
    const L = def.lengthM;
    const W = def.widthM;
    const liftY = v.z || 0;
    const shScale = Math.max(0.5, 1 - liftY * 0.04);
    mat4FromHeading(v.x, 0.06, v.y, v.angle, L * 1.12 * shScale, 0.02, W * 1.16 * shScale, modelMat);
    drawSolid(meshes.box, modelMat, [0, 0, 0], 0.36, 0);

    if (isNight || isDusk) {
      const beamLen = isNight ? 20 : 11;
      const parent = mat4FromHeading(v.x, 0, v.y, v.angle, 1, 1, 1, parentMat);
      drawLocalPart(parent, meshes.box, L * 0.5 + beamLen * 0.5, 0.14, 0, beamLen, 0.02, W * 2.2, [1.0, 0.94, 0.68], isNight ? 0.18 : 0.09, 1.0);
    }
  };

  const drawPerson3D = (x, z, yaw, shirtRgb, walkPhase, isPlayer = false) => {
    const bob = Math.abs(Math.sin(walkPhase)) * 0.08;
    const parent = mat4FromHeading(x, 0, z, yaw, 1, 1, 1, parentMat);
    drawLocalPart(parent, meshes.box, 0, 0.45 + bob, 0.14, 0.22, 0.85, 0.22, [0.16, 0.22, 0.30]);
    drawLocalPart(parent, meshes.box, 0, 0.45 + bob, -0.14, 0.22, 0.85, 0.22, [0.16, 0.22, 0.30]);
    drawLocalPart(parent, meshes.box, 0, 1.2 + bob, 0, 0.32, 0.72, 0.54, shirtRgb);
    drawLocalPart(parent, meshes.box, 0, 1.78 + bob, 0, 0.34, 0.36, 0.34, [0.95, 0.80, 0.66]);
    if (isPlayer) {
      drawLocalPart(parent, meshes.cylinder, 0, 0.08, 0, 1.2, 0.06, 1.2, [0.06, 0.72, 0.50], 0.65, 0.8);
    }
  };

  const render = (scene) => {
    const {
      viewW,
      viewH,
      cam,
      timeMode,
      simTime,
      tiles,
      landmarksWorld,
      buildingGrid,
      roadGrid,
      gpsRoute,
      gpsColor,
      customWaypoint,
      vehicles,
      player,
      pedestrians,
      acornsWorld,
      collectedAcorns,
      trapsWorld,
      rampsWorld,
      waterZonesWorld,
      missionBeacons,
      activeMissionTarget,
      particles,
      tireMarks,
      treesWorld
    } = scene;

    const dpr = Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2);
    const needW = Math.round(Math.max(320, viewW) * dpr);
    const needH = Math.round(Math.max(320, viewH) * dpr);
    if (canvas.width !== needW || canvas.height !== needH) {
      canvas.width = needW;
      canvas.height = needH;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);

    const isNight = timeMode === "night";
    const isDusk = timeMode === "dusk";
    const nightFactor = isNight ? 1.0 : isDusk ? 0.55 : 0.0;

    // Atmosphere & lighting palette
    const sky = isNight ? [0.04, 0.07, 0.14] : isDusk ? [0.76, 0.42, 0.30] : [0.47, 0.71, 0.91];
    const fog = isNight ? [0.05, 0.08, 0.16] : isDusk ? [0.68, 0.42, 0.34] : [0.62, 0.78, 0.92];
    const sunDir = isNight ? [-0.3, 0.7, -0.4] : isDusk ? [0.8, 0.25, 0.4] : [0.45, 0.82, 0.35];
    const sunCol = isNight ? [0.35, 0.45, 0.72] : isDusk ? [1.0, 0.62, 0.42] : [1.0, 0.96, 0.88];
    const ambient = isNight ? [0.22, 0.27, 0.40] : isDusk ? [0.48, 0.38, 0.42] : [0.58, 0.64, 0.68];
    const groundTint = isNight ? [0.34, 0.39, 0.56] : isDusk ? [0.88, 0.72, 0.62] : [1.0, 1.0, 1.0];
    const fogStart = 210;
    const fogEnd = 820;

    // Camera eye/target based on active 3D mode
    const mode = CAMERA_MODES[cam.modeIdx || 0] || "chase";
    const yaw = cam.yaw;
    const fwdX = Math.cos(yaw);
    const fwdZ = Math.sin(yaw);
    const lift = player.vehicle ? player.vehicle.z || 0 : 0;
    const spd = player.speed || 0;

    let eye;
    let target;
    let fovDeg = 58;
    if (mode === "hood") {
      const noseDist = player.vehicle ? player.vehicle.def.lengthM * 0.28 : 0.4;
      const eyeH = player.vehicle ? 1.85 + lift : 1.72;
      eye = [player.x + fwdX * noseDist, eyeH, player.y + fwdZ * noseDist];
      target = [player.x + fwdX * 45, eyeH - 0.6, player.y + fwdZ * 45];
      fovDeg = 68;
    } else if (mode === "bird") {
      eye = [player.x - fwdX * 26, 52 + lift * 0.5, player.y - fwdZ * 26];
      target = [player.x + fwdX * 14, 0, player.y + fwdZ * 14];
      fovDeg = 52;
    } else {
      const dist = player.vehicle ? 15 + Math.min(9, spd * 0.24) : 9.5;
      const height = player.vehicle ? 7.8 + Math.min(3.5, spd * 0.08) + lift * 0.5 : 5.4;
      eye = [player.x - fwdX * dist, height, player.y - fwdZ * dist];
      target = [player.x + fwdX * (player.vehicle ? 12 : 6), 1.4 + lift * 0.4, player.y + fwdZ * (player.vehicle ? 12 : 6)];
      fovDeg = 58 + Math.min(10, spd * 0.25);
    }

    mat4Perspective((fovDeg * Math.PI) / 180, viewW / Math.max(1, viewH), 0.6, 1300, projMat);
    mat4LookAt(eye, target, [0, 1, 0], viewMat);
    mat4Multiply(projMat, viewMat, viewProj);

    gl.clearColor(sky[0], sky[1], sky[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);

    // 1. 3D Textured Satellite Ground (Zoom 16 base + Zoom 17 + Zoom 18 30cm crisp!)
    gl.useProgram(groundProg);
    gl.uniformMatrix4fv(gLoc.uMVP, false, viewProj);
    gl.uniform3f(gLoc.uTint, groundTint[0], groundTint[1], groundTint[2]);
    gl.uniform3f(gLoc.uFogColor, fog[0], fog[1], fog[2]);
    gl.uniform1f(gLoc.uFogStart, fogStart);
    gl.uniform1f(gLoc.uFogEnd, fogEnd);
    gl.uniform3f(gLoc.uCamPos, eye[0], eye[1], eye[2]);
    gl.uniform1i(gLoc.uTex, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, gPosBuf);
    gl.vertexAttribPointer(gLoc.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(gLoc.aPos);
    gl.bindBuffer(gl.ARRAY_BUFFER, gUvBuf);
    gl.vertexAttribPointer(gLoc.aUv, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(gLoc.aUv);

    gl.activeTexture(gl.TEXTURE0);
    const drawGroundTiles = (radiusM, zoom, yOff) => {
      const list = getTileCoordsForWorldRadius(player.x, player.y, radiusM, zoom);
      for (const t of list) {
        const satEntry = tiles.getSat ? tiles.getSat(t.z, t.tx, t.ty) : null;
        let tex = getTileTexture(satEntry);
        if (!tex && satEntry?.failed && zoom <= 17) {
          tex = getTileTexture(tiles.get(t.z, t.tx, t.ty));
        }
        if (!tex) continue;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        mat4FromHeading(t.minX, yOff, t.minY, 0, t.sizeWorld + 0.4, 1, t.sizeWorld + 0.4, modelMat);
        gl.uniformMatrix4fv(gLoc.uModel, false, modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
    };

    drawGroundTiles(820, 16, -0.06);
    drawGroundTiles(340, 17, 0.0);
    drawGroundTiles(155, 18, 0.01);
    gl.disableVertexAttribArray(gLoc.aUv);

    // 1a. Crisp 3D Vector Asphalt Roads (with curbs & dashed centerlines)
    const roadMesh = ensureRoadMesh(roadGrid);
    if (roadMesh && roadMesh.count > 0) {
      gl.useProgram(roadProg);
      gl.uniformMatrix4fv(rdLoc.uViewProj, false, viewProj);
      gl.uniform3f(rdLoc.uSunColor, sunCol[0], sunCol[1], sunCol[2]);
      gl.uniform3f(rdLoc.uAmbient, ambient[0], ambient[1], ambient[2]);
      gl.uniform3f(rdLoc.uFogColor, fog[0], fog[1], fog[2]);
      gl.uniform1f(rdLoc.uFogStart, fogStart);
      gl.uniform1f(rdLoc.uFogEnd, fogEnd);
      gl.uniform3f(rdLoc.uCamPos, eye[0], eye[1], eye[2]);
      gl.uniform1f(rdLoc.uNightFactor, nightFactor);

      gl.bindBuffer(gl.ARRAY_BUFFER, roadMesh.posBuf);
      gl.vertexAttribPointer(rdLoc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(rdLoc.aPos);
      gl.bindBuffer(gl.ARRAY_BUFFER, roadMesh.coordBuf);
      gl.vertexAttribPointer(rdLoc.aRoadCoord, 2, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(rdLoc.aRoadCoord);
      gl.bindBuffer(gl.ARRAY_BUFFER, roadMesh.hwBuf);
      gl.vertexAttribPointer(rdLoc.aHalfWidth, 1, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(rdLoc.aHalfWidth);
      gl.drawArrays(gl.TRIANGLES, 0, roadMesh.count);
      gl.disableVertexAttribArray(rdLoc.aRoadCoord);
      gl.disableVertexAttribArray(rdLoc.aHalfWidth);
    }

    // 1b. Batched ALL Real Terfens 3D Buildings (Procedural Walls + Satellite-Photo Roofs!)
    const hasRealBuildings = Boolean(buildingGrid && buildingGrid.tiles && buildingGrid.tiles.size > 0);
    if (hasRealBuildings) {
      const hausLm = landmarksWorld.find((l) => l.id === "hausamkopf");
      const nearTileCoords = getTileCoordsForWorldRadius(player.x, player.y, 320, 17);
      const visibleBatches = [];

      for (let i = 0; i < nearTileCoords.length; i += 1) {
        const tc = nearTileCoords[i];
        const tKey = `${tc.tx}/${tc.ty}`;
        const bucket = buildingGrid.tiles.get(tKey);
        if (!bucket || bucket.buildings.length === 0) continue;
        let batch = tileMeshCache.get(tKey);
        if (!batch) {
          batch = buildTileBuildingBatch(tc.tx, tc.ty, bucket.buildings, hausLm);
          tileMeshCache.set(tKey, batch);
        }
        visibleBatches.push({ tx: tc.tx, ty: tc.ty, batch });
      }

      if (visibleBatches.length > 0) {
        // Wall pass
        gl.useProgram(wallProg);
        gl.uniformMatrix4fv(wLoc.uViewProj, false, viewProj);
        gl.uniform3f(wLoc.uSunDir, sunDir[0], sunDir[1], sunDir[2]);
        gl.uniform3f(wLoc.uSunColor, sunCol[0], sunCol[1], sunCol[2]);
        gl.uniform3f(wLoc.uAmbient, ambient[0], ambient[1], ambient[2]);
        gl.uniform3f(wLoc.uFogColor, fog[0], fog[1], fog[2]);
        gl.uniform1f(wLoc.uFogStart, fogStart);
        gl.uniform1f(wLoc.uFogEnd, fogEnd);
        gl.uniform3f(wLoc.uCamPos, eye[0], eye[1], eye[2]);
        gl.uniform1f(wLoc.uNightFactor, nightFactor);

        for (let i = 0; i < visibleBatches.length; i += 1) {
          const { batch } = visibleBatches[i];
          if (!batch.wallCount) continue;
          gl.bindBuffer(gl.ARRAY_BUFFER, batch.wPos);
          gl.vertexAttribPointer(wLoc.aPos, 3, gl.FLOAT, false, 0, 0);
          gl.enableVertexAttribArray(wLoc.aPos);
          gl.bindBuffer(gl.ARRAY_BUFFER, batch.wNorm);
          gl.vertexAttribPointer(wLoc.aNorm, 3, gl.FLOAT, false, 0, 0);
          gl.enableVertexAttribArray(wLoc.aNorm);
          gl.bindBuffer(gl.ARRAY_BUFFER, batch.wCol);
          gl.vertexAttribPointer(wLoc.aColor, 3, gl.FLOAT, false, 0, 0);
          gl.enableVertexAttribArray(wLoc.aColor);
          gl.bindBuffer(gl.ARRAY_BUFFER, batch.wCoord);
          gl.vertexAttribPointer(wLoc.aWallCoord, 2, gl.FLOAT, false, 0, 0);
          gl.enableVertexAttribArray(wLoc.aWallCoord);
          gl.drawArrays(gl.TRIANGLES, 0, batch.wallCount);
        }
        gl.disableVertexAttribArray(wLoc.aColor);
        gl.disableVertexAttribArray(wLoc.aWallCoord);

        // Satellite-Photo Roof pass
        gl.useProgram(roofProg);
        gl.uniformMatrix4fv(rLoc.uViewProj, false, viewProj);
        gl.uniform3f(rLoc.uSunDir, sunDir[0], sunDir[1], sunDir[2]);
        gl.uniform3f(rLoc.uSunColor, sunCol[0], sunCol[1], sunCol[2]);
        gl.uniform3f(rLoc.uAmbient, ambient[0], ambient[1], ambient[2]);
        gl.uniform3f(rLoc.uFogColor, fog[0], fog[1], fog[2]);
        gl.uniform1f(rLoc.uFogStart, fogStart);
        gl.uniform1f(rLoc.uFogEnd, fogEnd);
        gl.uniform3f(rLoc.uCamPos, eye[0], eye[1], eye[2]);
        gl.uniform1i(rLoc.uTex, 0);
        gl.activeTexture(gl.TEXTURE0);

        for (let i = 0; i < visibleBatches.length; i += 1) {
          const { tx, ty, batch } = visibleBatches[i];
          if (!batch.roofCount) continue;
          const satEntry = tiles.getSat ? tiles.getSat(17, tx, ty) : null;
          let tex = getTileTexture(satEntry);
          if (!tex && satEntry?.failed) tex = getTileTexture(tiles.get(17, tx, ty));
          if (!tex) continue;
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.bindBuffer(gl.ARRAY_BUFFER, batch.rPos);
          gl.vertexAttribPointer(rLoc.aPos, 3, gl.FLOAT, false, 0, 0);
          gl.enableVertexAttribArray(rLoc.aPos);
          gl.bindBuffer(gl.ARRAY_BUFFER, batch.rNorm);
          gl.vertexAttribPointer(rLoc.aNorm, 3, gl.FLOAT, false, 0, 0);
          gl.enableVertexAttribArray(rLoc.aNorm);
          gl.bindBuffer(gl.ARRAY_BUFFER, batch.rUv);
          gl.vertexAttribPointer(rLoc.aUv, 2, gl.FLOAT, false, 0, 0);
          gl.enableVertexAttribArray(rLoc.aUv);
          gl.drawArrays(gl.TRIANGLES, 0, batch.roofCount);
        }
        gl.disableVertexAttribArray(rLoc.aUv);
      }
    }

    // 2. Lit 3D Geometry Pass
    activeMesh = null;
    gl.useProgram(solidProg);
    gl.uniformMatrix4fv(sLoc.uViewProj, false, viewProj);
    gl.uniform3f(sLoc.uSunDir, sunDir[0], sunDir[1], sunDir[2]);
    gl.uniform3f(sLoc.uSunColor, sunCol[0], sunCol[1], sunCol[2]);
    gl.uniform3f(sLoc.uAmbient, ambient[0], ambient[1], ambient[2]);
    gl.uniform3f(sLoc.uFogColor, fog[0], fog[1], fog[2]);
    gl.uniform1f(sLoc.uFogStart, fogStart);
    gl.uniform1f(sLoc.uFogEnd, fogEnd);
    gl.uniform3f(sLoc.uCamPos, eye[0], eye[1], eye[2]);

    // 2a. Stylized Tyrolean / Karwendel mountain ring on the horizon
    const mtnBaseCol = isNight ? [0.08, 0.12, 0.20] : isDusk ? [0.36, 0.28, 0.34] : [0.30, 0.42, 0.44];
    const snowCol = isNight ? [0.35, 0.42, 0.56] : [0.92, 0.94, 0.97];
    for (let i = 0; i < 18; i += 1) {
      const a = (i / 18) * Math.PI * 2;
      const dist = 760;
      const mx = player.x + Math.cos(a) * dist;
      const mz = player.y + Math.sin(a) * dist;
      const mh = 115 + (i % 4) * 38;
      const mw = 210 + (i % 3) * 45;
      mat4FromHeading(mx, -2, mz, a, mw, mh, mw, modelMat);
      drawSolid(meshes.pyramid, modelMat, mtnBaseCol);
      mat4FromHeading(mx, mh * 0.62, mz, a, mw * 0.38, mh * 0.38, mw * 0.38, modelMat);
      drawSolid(meshes.pyramid, modelMat, snowCol, 1, 0.08);
    }

    // 2b. Tire skid marks
    for (const tm of tireMarks) {
      if (Math.hypot(tm.x - player.x, tm.y - player.y) > 220) continue;
      drawBox(tm.x, 0.05, tm.y, 0, 0.9, 0.03, 0.9, [0.08, 0.08, 0.09], 1, 0);
    }

    // 2c. 3D Stunt Ramps
    for (const ramp of rampsWorld) {
      if (Math.hypot(ramp.x - player.x, ramp.y - player.y) > 420) continue;
      mat4FromHeading(ramp.x, 0.02, ramp.y, ramp.angle, ramp.lengthM, 2.7, ramp.widthM, modelMat);
      drawSolid(meshes.wedge, modelMat, [0.96, 0.62, 0.06], 1, 0.15);
    }

    // 2d. 3D Speed Traps (Blitzer)
    for (const trap of trapsWorld) {
      if (Math.hypot(trap.x - player.x, trap.y - player.y) > 420) continue;
      drawBox(trap.x, 1.9, trap.y, 0, 0.32, 3.8, 0.32, [0.32, 0.36, 0.40]);
      drawBox(trap.x, 3.7, trap.y, 0, 0.72, 0.72, 0.72, trap.cooldown > 10 ? [1.0, 0.2, 0.2] : [0.92, 0.24, 0.22], 1, 0.55);
    }

    // 2e. 3D Landmark hero accents (or full landmarks if vector JSON failed to load)
    for (const lm of landmarksWorld) {
      if (Math.hypot(lm.x - player.x, lm.y - player.y) > 520) continue;
      drawLandmark3D(lm, isNight, isDusk, simTime, hasRealBuildings);
    }

    // 2f. 3D Alpine Pine Trees (offroad only)
    if (Array.isArray(treesWorld)) {
      for (const tree of treesWorld) {
        if (Math.hypot(tree.x - player.x, tree.y - player.y) > 360) continue;
        const h = tree.h || 9;
        drawBox(tree.x, h * 0.18, tree.y, 0, 0.55, h * 0.36, 0.55, [0.36, 0.24, 0.15]);
        mat4FromHeading(tree.x, h * 0.28, tree.y, tree.a, 3.8, h * 0.48, 3.8, modelMat);
        drawSolid(meshes.pyramid, modelMat, [0.10, 0.34, 0.18]);
        mat4FromHeading(tree.x, h * 0.56, tree.y, tree.a + 0.7, 2.7, h * 0.46, 2.7, modelMat);
        drawSolid(meshes.pyramid, modelMat, [0.13, 0.42, 0.22]);
      }
    }

    // 2g. Spinning Golden Acorns
    for (const a of acornsWorld) {
      if (collectedAcorns.includes(a.id)) continue;
      if (Math.hypot(a.x - player.x, a.y - player.y) > 380) continue;
      const hover = 1.6 + Math.sin(simTime * 4 + a.x) * 0.35;
      mat4FromHeading(a.x, hover, a.y, simTime * 2.4, 1.5, 1.9, 1.5, modelMat);
      drawSolid(meshes.cylinder, modelMat, [0.98, 0.78, 0.24], 1, 0.65);
    }

    // 2h. Pedestrians & On-Foot Player
    for (const ped of pedestrians) {
      if (Math.hypot(ped.x - player.x, ped.y - player.y) > 220) continue;
      drawPerson3D(ped.x, ped.y, ped.angle, hexToRgb(ped.color, [0.85, 0.35, 0.35]), simTime * 5 + ped.homeX);
    }
    if (!player.vehicle) {
      drawPerson3D(player.x, player.y, player.angle, [0.06, 0.74, 0.48], player.speed > 0.3 ? simTime * 11 : 0, true);
    }

    // 2i. All 3D Vehicles
    for (const v of vehicles) {
      if (Math.hypot(v.x - player.x, v.y - player.y) > 360) continue;
      v.isPlayer = v === player.vehicle;
      drawVehicle3D(v, isNight, isDusk, simTime);
    }

    // 2j. Transparent pass: Shadows, Headlight Beams, Water, Beacons, Mission Beam, Particles
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);

    for (const v of vehicles) {
      if (Math.hypot(v.x - player.x, v.y - player.y) > 360) continue;
      drawVehicleShadowAndBeam(v, isNight, isDusk);
    }

    // Badesee Weißlahn shimmering water
    for (const wz of waterZonesWorld) {
      if (Math.hypot(wz.x - player.x, wz.y - player.y) > 580) continue;
      mat4FromHeading(wz.x, 0.08, wz.y, 0, wz.radiusX * 2, 0.06, wz.radiusY * 2, modelMat);
      drawSolid(meshes.cylinder, modelMat, [0.06, 0.56, 0.80], 0.45, 0.18);
    }

    // Sleek mission start beacons (ground ring + slender light beam)
    for (const b of missionBeacons) {
      if (Math.hypot(b.x - player.x, b.y - player.y) > 460) continue;
      const pulse = 0.88 + 0.12 * Math.sin(simTime * 5);
      mat4FromHeading(b.x, 0.10, b.y, 0, 7.5 * pulse, 0.18, 7.5 * pulse, modelMat);
      drawSolid(meshes.cylinder, modelMat, [0.16, 0.86, 0.54], 0.42, 0.85);
      mat4FromHeading(b.x, 0.18, b.y, 0, 1.6, 26, 1.6, modelMat);
      drawSolid(meshes.cylinder, modelMat, [0.16, 0.86, 0.54], 0.22, 0.85);
    }

    // 3D Street-Following GPS Route Ribbon on Asphalt
    if (Array.isArray(gpsRoute) && gpsRoute.length >= 2) {
      const rCol = Array.isArray(gpsColor) ? gpsColor : [0.96, 0.77, 0.32];
      const pulseAlpha = 0.52 + 0.14 * Math.sin(simTime * 6);
      for (let i = 0; i < gpsRoute.length - 1; i += 1) {
        const a = gpsRoute[i];
        const b = gpsRoute[i + 1];
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        if (Math.hypot(mx - player.x, my - player.y) > 260) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const segLen = Math.hypot(dx, dy);
        if (segLen < 0.4) continue;
        const ang = Math.atan2(dy, dx);
        mat4FromHeading(mx, 0.085, my, ang, segLen + 0.6, 0.05, 1.6, modelMat);
        drawSolid(meshes.box, modelMat, rCol, pulseAlpha, 0.92);
      }
    }

    // Pulsing golden Pay 'n' Spray ground ring
    for (const lm of landmarksWorld) {
      if (!lm.isGarage) continue;
      if (Math.hypot(lm.x - player.x, lm.y - player.y) > 460) continue;
      const pulse = 0.88 + 0.12 * Math.sin(simTime * 4);
      mat4FromHeading(lm.x, 0.12, lm.y, simTime * 0.5, 22 * pulse, 0.28, 22 * pulse, modelMat);
      drawSolid(meshes.cylinder, modelMat, [0.96, 0.77, 0.32], 0.28, 0.75);
    }

    // Custom Map GPS Waypoint Beacon (sleek cyan ring + tall slender beam)
    if (customWaypoint && typeof customWaypoint.x === "number") {
      const pulse = 0.9 + 0.1 * Math.sin(simTime * 5.5);
      mat4FromHeading(customWaypoint.x, 0.11, customWaypoint.y, 0, 9.0 * pulse, 0.24, 9.0 * pulse, modelMat);
      drawSolid(meshes.cylinder, modelMat, [0.22, 0.82, 0.96], 0.48, 0.95);
      mat4FromHeading(customWaypoint.x, 0.20, customWaypoint.y, 0, 2.2, 68, 2.2, modelMat);
      drawSolid(meshes.cylinder, modelMat, [0.22, 0.82, 0.96], 0.24, 0.95);
    }

    // Active mission target beacon (ground ring + tall slender gold beam)
    if (activeMissionTarget) {
      const pulse = 0.9 + 0.1 * Math.sin(simTime * 6);
      mat4FromHeading(activeMissionTarget.x, 0.11, activeMissionTarget.y, 0, 10.5 * pulse, 0.26, 10.5 * pulse, modelMat);
      drawSolid(meshes.cylinder, modelMat, [0.98, 0.78, 0.25], 0.46, 0.95);
      mat4FromHeading(activeMissionTarget.x, 0.22, activeMissionTarget.y, 0, 2.8, 92, 2.8, modelMat);
      drawSolid(meshes.cylinder, modelMat, [0.98, 0.78, 0.25], 0.25, 0.92);
    }

    // 3D Particles
    for (const pt of particles) {
      const alpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      const sz = Math.max(0.25, pt.size * 0.22);
      drawBox(pt.x, 0.8 + (1 - alpha) * 2.2, pt.y, 0, sz, sz, sz, hexToRgb(pt.color, [1, 0.7, 0.2]), alpha, 0.75);
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);

    return {
      viewProj: new Float32Array(viewProj),
      eye,
      target,
      mode
    };
  };

  return {
    render,
    dispose() {
      for (const tex of texCache.values()) gl.deleteTexture(tex);
      texCache.clear();
      for (const batch of tileMeshCache.values()) {
        if (batch.wPos) gl.deleteBuffer(batch.wPos);
        if (batch.wNorm) gl.deleteBuffer(batch.wNorm);
        if (batch.wCol) gl.deleteBuffer(batch.wCol);
        if (batch.wCoord) gl.deleteBuffer(batch.wCoord);
        if (batch.rPos) gl.deleteBuffer(batch.rPos);
        if (batch.rNorm) gl.deleteBuffer(batch.rNorm);
        if (batch.rUv) gl.deleteBuffer(batch.rUv);
      }
      tileMeshCache.clear();
      if (roadMeshCache) {
        if (roadMeshCache.posBuf) gl.deleteBuffer(roadMeshCache.posBuf);
        if (roadMeshCache.coordBuf) gl.deleteBuffer(roadMeshCache.coordBuf);
        if (roadMeshCache.hwBuf) gl.deleteBuffer(roadMeshCache.hwBuf);
        roadMeshCache = null;
        roadMeshSource = null;
      }
    }
  };
}
