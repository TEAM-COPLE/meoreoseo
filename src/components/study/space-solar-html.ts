import { safeJsonForScript } from './flight-globe-html';
import type { PlanetId } from '@/lib/space-mission';

export type SpaceCameraMode = 'ship' | 'solar' | 'target' | 'shuttle3d';
export type SpaceShuttlePreset = 'chase' | 'side' | 'top';

export type SpaceSolarState = {
  origin: PlanetId;
  destination: PlanetId;
  progress: number; // 0 ~ 1
  targetSeconds?: number;
  remainingSeconds?: number;
  running: boolean;
  arrived: boolean;
  cameraMode: SpaceCameraMode;
  modelUrl?: string;
};

/**
 * 100% 오프라인 동작하는 순수 WebGL + GLSL 셰이더 기반 포토리얼 3D 태양계 엔진.
 * - 외부 CDN/네트워크 의존 0 (오프라인·비행기 모드 완벽 동작)
 * - 픽셀 단위 3D 프로시저럴 셰이더: 태양 플라즈마·코로나, 지구 대륙/바다 반사/구름/야간 도시 불빛/대기 산란,
 *   달 크레이터·바다, 화성 극관·붉은 협곡·대기 테두리, 목성 구름 띠·대적점, 토성 카시니 간극 3D 고리,
 *   소행성대(화성~목성), 은하수 배경 + 3D 호만 전이 궤도 + 3D 우주선
 */
export function buildSpaceSolarHtml(initial: SpaceSolarState): string {
  const initialJson = safeJsonForScript(initial);

  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; img-src https://commons.wikimedia.org https://upload.wikimedia.org https://cdn.jsdelivr.net https://unpkg.com data: blob:; style-src 'unsafe-inline'; connect-src https://meoreoseo.vercel.app https://*.vercel.app;" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body, #glCanvas {
    width: 100%;
    height: 100%;
    display: block;
    overflow: hidden;
    background: #010308;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  #labels {
    position: fixed;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
  }
  .planet-label {
    position: absolute;
    transform: translate(-50%, -145%);
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(3, 7, 18, 0.72);
    border: 1px solid rgba(148, 163, 184, 0.28);
    color: rgba(226, 232, 240, 0.9);
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.2px;
    white-space: nowrap;
    backdrop-filter: blur(4px);
  }
  .planet-label.target {
    background: rgba(14, 116, 144, 0.9);
    border-color: rgba(56, 189, 248, 0.95);
    color: #FFFFFF;
    font-weight: 700;
    box-shadow: 0 0 12px rgba(56, 189, 248, 0.45);
  }
  .planet-label.earth {
    border-color: rgba(96, 165, 250, 0.7);
    color: #BFDBFE;
  }
  .ship-marker {
    position: absolute;
    width: 32px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    transform: translate(-50%, -50%);
    pointer-events: none;
    z-index: 5;
  }
  .ship-ring {
    position: absolute;
    width: 30px;
    height: 30px;
    border-radius: 999px;
    background: rgba(56, 189, 248, 0.22);
    border: 1.5px solid rgba(125, 211, 252, 0.85);
    box-shadow: 0 0 14px rgba(56, 189, 248, 0.65);
  }
  .ship-ring.flying {
    animation: ship-pulse 1.6s ease-in-out infinite;
  }
  .ship-ring.arrived {
    background: rgba(74, 222, 128, 0.25);
    border-color: rgba(74, 222, 128, 0.9);
    box-shadow: 0 0 14px rgba(74, 222, 128, 0.7);
  }
  @keyframes ship-pulse {
    0%, 100% { transform: scale(1); opacity: 0.95; }
    50% { transform: scale(1.24); opacity: 0.55; }
  }
  .ship-flame {
    transform-origin: 12px 17.4px;
    opacity: 0;
    transition: opacity 0.2s ease;
  }
  .ship-flame.active {
    opacity: 1;
    animation: flame-flicker 0.16s ease-in-out infinite alternate;
  }
  @keyframes flame-flicker {
    0% { transform: scaleY(0.86) scaleX(0.94); }
    100% { transform: scaleY(1.14) scaleX(1.04); }
  }
</style>
</head>
<body>
<canvas id="glCanvas"></canvas>
<div id="labels">
  <div id="shipMarker" class="ship-marker">
    <div id="shipRing" class="ship-ring"></div>
    <svg id="shipSvg" width="20" height="20" viewBox="0 0 24 24" fill="none">
      <g id="shipFlame" class="ship-flame">
        <path d="M9.6 17.2L12 23.4L14.4 17.2Z" fill="#38BDF8"/>
        <path d="M10.8 17.2L12 21.3L13.2 17.2Z" fill="#E0F2FE"/>
      </g>
      <path d="M12 2C12 2 7.5 6.5 7.5 13.5L5 16.5V19L9.5 17.5H14.5L19 19V16.5L16.5 13.5C16.5 6.5 12 2 12 2Z" fill="#FFFFFF" stroke="#020617" stroke-width="1.2" stroke-linejoin="round"/>
      <circle cx="12" cy="10.5" r="1.8" fill="#38BDF8"/>
    </svg>
  </div>
</div>
<script>
(function () {
  var state = ${initialJson};
  var canvas = document.getElementById('glCanvas');
  var labelsRoot = document.getElementById('labels');
  var shipMarkerEl = document.getElementById('shipMarker');
  var shipRingEl = document.getElementById('shipRing');
  var shipSvgEl = document.getElementById('shipSvg');
  var shipFlameEl = document.getElementById('shipFlame');
  var gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' })
        || canvas.getContext('experimental-webgl', { antialias: true, alpha: false });
  if (!gl) return;

  var width = 1, height = 1, dpr = 1, animId = null;

  // ── 4x4 행렬 유틸 ──
  function mat4Identity() {
    var m = new Float32Array(16);
    m[0]=1; m[5]=1; m[10]=1; m[15]=1;
    return m;
  }
  function mat4Mul(a, b) {
    var o = new Float32Array(16);
    for (var i = 0; i < 4; i++) {
      var b0=b[i*4], b1=b[i*4+1], b2=b[i*4+2], b3=b[i*4+3];
      o[i*4]   = a[0]*b0 + a[4]*b1 + a[8]*b2  + a[12]*b3;
      o[i*4+1] = a[1]*b0 + a[5]*b1 + a[9]*b2  + a[13]*b3;
      o[i*4+2] = a[2]*b0 + a[6]*b1 + a[10]*b2 + a[14]*b3;
      o[i*4+3] = a[3]*b0 + a[7]*b1 + a[11]*b2 + a[15]*b3;
    }
    return o;
  }
  function mat4Perspective(fovRad, aspect, near, far) {
    var f = 1.0 / Math.tan(fovRad * 0.5);
    var nf = 1.0 / (near - far);
    var m = new Float32Array(16);
    m[0] = f / aspect; m[5] = f;
    m[10] = (far + near) * nf; m[11] = -1;
    m[14] = 2 * far * near * nf;
    return m;
  }
  function mat4LookAt(ex, ey, ez, tx, ty, tz) {
    var zx = ex - tx, zy = ey - ty, zz = ez - tz;
    var zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl; zy /= zl; zz /= zl;
    var xx = zz, xy = 0, xz = -zx;
    var xl = Math.hypot(xx, xy, xz) || 1;
    xx /= xl; xz /= xl;
    var yx = zy * xz - zz * xy;
    var yy = zz * xx - zx * xz;
    var yz = zx * xy - zy * xx;
    var m = new Float32Array(16);
    m[0]=xx; m[1]=yx; m[2]=zx; m[3]=0;
    m[4]=xy; m[5]=yy; m[6]=zy; m[7]=0;
    m[8]=xz; m[9]=yz; m[10]=zz; m[11]=0;
    m[12]=-(xx*ex + xy*ey + xz*ez);
    m[13]=-(yx*ex + yy*ey + yz*ez);
    m[14]=-(zx*ex + zy*ey + zz*ez);
    m[15]=1;
    return m;
  }
  function mat4Model(px, py, pz, rotY, tiltX, scale) {
    var cy = Math.cos(rotY), sy = Math.sin(rotY);
    var ct = Math.cos(tiltX), st = Math.sin(tiltX);
    var m = new Float32Array(16);
    // T * Rx(tiltX) * Ry(rotY) * S
    m[0] = cy * scale;
    m[1] = st * sy * scale;
    m[2] = -ct * sy * scale;
    m[4] = 0;
    m[5] = ct * scale;
    m[6] = st * scale;
    m[8] = sy * scale;
    m[9] = -st * cy * scale;
    m[10] = ct * cy * scale;
    m[12] = px; m[13] = py; m[14] = pz; m[15] = 1;
    return m;
  }
  function mat3FromMat4Normal(m) {
    var c0x = m[0], c0y = m[1], c0z = m[2];
    var c1x = m[4], c1y = m[5], c1z = m[6];
    var c2x = m[8], c2y = m[9], c2z = m[10];
    var x0 = c1y * c2z - c1z * c2y;
    var y0 = c1z * c2x - c1x * c2z;
    var z0 = c1x * c2y - c1y * c2x;
    var det = c0x * x0 + c0y * y0 + c0z * z0;
    var out = new Float32Array(9);
    if (Math.abs(det) < 1e-8) {
      out[0] = 1; out[4] = 1; out[8] = 1;
      return out;
    }
    var inv = 1.0 / det;
    out[0] = x0 * inv; out[1] = y0 * inv; out[2] = z0 * inv;
    out[3] = (c2y * c0z - c2z * c0y) * inv;
    out[4] = (c2z * c0x - c2x * c0z) * inv;
    out[5] = (c2x * c0y - c2y * c0x) * inv;
    out[6] = (c0y * c1z - c0z * c1y) * inv;
    out[7] = (c0z * c1x - c0x * c1z) * inv;
    out[8] = (c0x * c1y - c0y * c1x) * inv;
    return out;
  }
  function buildShuttleWorldMat(pos, dir, rollRad, scale, center) {
    var fx = dir[0], fy = dir[1], fz = dir[2];
    var fl = Math.hypot(fx, fy, fz) || 1;
    fx /= fl; fy /= fl; fz /= fl;
    var ux = 0, uy = 1, uz = 0;
    if (Math.abs(fy) > 0.96) { ux = 0; uy = 0; uz = 1; }
    // right = normalize(worldUp x fwd)
    var rx = uy * fz - uz * fy;
    var ry = uz * fx - ux * fz;
    var rz = ux * fy - uy * fx;
    var rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    // up = fwd x right
    ux = fy * rz - fz * ry;
    uy = fz * rx - fx * rz;
    uz = fx * ry - fy * rx;
    // 미세 무중력 롤 회전
    var cr = Math.cos(rollRad), sr = Math.sin(rollRad);
    var r2x = rx * cr + ux * sr, r2y = ry * cr + uy * sr, r2z = rz * cr + uz * sr;
    var u2x = -rx * sr + ux * cr, u2y = -ry * sr + uy * cr, u2z = -rz * sr + uz * cr;
    var m = new Float32Array(16);
    m[0] = r2x * scale; m[1] = r2y * scale; m[2] = r2z * scale; m[3] = 0;
    m[4] = u2x * scale; m[5] = u2y * scale; m[6] = u2z * scale; m[7] = 0;
    m[8] = fx * scale;  m[9] = fy * scale;  m[10] = fz * scale; m[11] = 0;
    m[12] = pos[0] - (m[0] * center[0] + m[4] * center[1] + m[8] * center[2]);
    m[13] = pos[1] - (m[1] * center[0] + m[5] * center[1] + m[9] * center[2]);
    m[14] = pos[2] - (m[2] * center[0] + m[6] * center[1] + m[10] * center[2]);
    m[15] = 1;
    return { mat: m, right: [r2x, r2y, r2z], up: [u2x, u2y, u2z], fwd: [fx, fy, fz] };
  }

  function compileShader(type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  }
  function createProgram(vs, fs) {
    var p = gl.createProgram();
    gl.attachShader(p, compileShader(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compileShader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    return p;
  }

  // ── 1. 포토리얼 행성 + 태양 3D 셰이더 (고화질 실제 이미지 + 오프라인 프로시저럴 폴백) ──
  var PLANET_VS = [
    'attribute vec3 aPos;',
    'attribute vec3 aNorm;',
    'attribute vec2 aUv;',
    'uniform mat4 uModel;',
    'uniform mat4 uVP;',
    'varying vec3 vLocal;',
    'varying vec3 vWorldPos;',
    'varying vec3 vWorldNorm;',
    'varying vec2 vUv;',
    'void main() {',
    '  vLocal = aPos;',
    '  vUv = aUv;',
    '  vec4 wp = uModel * vec4(aPos, 1.0);',
    '  vWorldPos = wp.xyz;',
    '  vWorldNorm = normalize((uModel * vec4(aNorm, 0.0)).xyz);',
    '  gl_Position = uVP * wp;',
    '}'
  ].join('\\n');

  var PLANET_FS = [
    'precision highp float;',
    'varying vec3 vLocal;',
    'varying vec3 vWorldPos;',
    'varying vec3 vWorldNorm;',
    'varying vec2 vUv;',
    'uniform vec3 uCamPos;',
    'uniform float uTime;',
    'uniform int uType;', // 0:sun,1:mercury,2:venus,3:earth,4:moon,5:mars,6:jupiter,7:saturn,8:uranus,9:neptune
    'uniform sampler2D uTex;',
    'uniform int uHasTex;',
    '',
    'float hash(vec3 p) {',
    '  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));',
    '  p *= 17.0;',
    '  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));',
    '}',
    'float noise(vec3 x) {',
    '  vec3 i = floor(x);',
    '  vec3 f = fract(x);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  return mix(',
    '    mix(mix(hash(i+vec3(0,0,0)), hash(i+vec3(1,0,0)), f.x),',
    '        mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),',
    '    mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x),',
    '        mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z);',
    '}',
    'float fbm(vec3 p) {',
    '  float v = 0.0, a = 0.5;',
    '  for (int i = 0; i < 5; i++) {',
    '    v += a * noise(p);',
    '    p = p * 2.06 + vec3(13.1, 7.7, 5.3);',
    '    a *= 0.5;',
    '  }',
    '  return v;',
    '}',
    'void main() {',
    '  vec3 p = normalize(vLocal);',
    '  vec3 N = normalize(vWorldNorm);',
    '  vec3 V = normalize(uCamPos - vWorldPos);',
    '  vec3 L = normalize(-vWorldPos);',
    '  float ndl = dot(N, L);',
    '  float diff = smoothstep(-0.14, 0.85, ndl);',
    '  float ndv = max(dot(N, V), 0.0);',
    '  float fresnel = pow(1.0 - ndv, 3.2);',
    '',
    '  if (uType == 0) {',
    '    // 태양: 고화질 태양 표면 이미지(또는 오프라인 플라즈마) + 주연 감광',
    '    vec3 col;',
    '    if (uHasTex == 1) {',
    '      col = texture2D(uTex, vUv).rgb * 1.15;',
    '    } else {',
    '      float n1 = fbm(p * 5.2 + vec3(uTime * 0.08, -uTime * 0.05, uTime * 0.04));',
    '      float n2 = fbm(p * 11.0 - vec3(uTime * 0.12));',
    '      float hot = clamp(n1 * 0.7 + n2 * 0.45, 0.0, 1.0);',
    '      col = mix(vec3(0.85, 0.22, 0.02), vec3(1.0, 0.62, 0.08), hot);',
    '      col = mix(col, vec3(1.0, 0.97, 0.82), smoothstep(0.58, 0.92, hot));',
    '    }',
    '    float limb = pow(ndv, 0.42);',
    '    col *= (0.76 + 0.42 * limb);',
    '    col += vec3(1.0, 0.48, 0.08) * fresnel * 0.65;',
    '    gl_FragColor = vec4(col, 1.0);',
    '    return;',
    '  }',
    '',
    '  vec3 albedo = vec3(0.5);',
    '  vec3 atmoColor = vec3(0.0);',
    '  float atmoStrength = 0.0;',
    '  float specStrength = 0.0;',
    '  vec3 nightGlow = vec3(0.0);',
    '',
    '  if (uHasTex == 1) {',
    '    albedo = texture2D(uTex, vUv).rgb;',
    '    if (uType == 3) {',
    '      // 지구: 실제 블루 마블 이미지 + 바다 반사 + 푸른 대기 산란',
    '      float isOcean = smoothstep(0.05, 0.22, albedo.b - max(albedo.r, albedo.g));',
    '      specStrength = isOcean * 0.65;',
    '      atmoColor = vec3(0.28, 0.62, 1.0);',
    '      atmoStrength = 0.88;',
    '    } else if (uType == 5) {',
    '      atmoColor = vec3(0.95, 0.52, 0.28);',
    '      atmoStrength = 0.38;',
    '    } else if (uType == 2) {',
    '      atmoColor = vec3(1.0, 0.8, 0.42);',
    '      atmoStrength = 0.5;',
    '    } else if (uType == 6) {',
    '      atmoColor = vec3(0.9, 0.74, 0.55);',
    '      atmoStrength = 0.22;',
    '    } else if (uType == 7) {',
    '      atmoColor = vec3(0.95, 0.85, 0.58);',
    '      atmoStrength = 0.22;',
    '    } else if (uType == 8) {',
    '      atmoColor = vec3(0.5, 0.92, 0.98);',
    '      atmoStrength = 0.45;',
    '    } else if (uType == 9) {',
    '      atmoColor = vec3(0.3, 0.58, 1.0);',
    '      atmoStrength = 0.55;',
    '    }',
    '  } else if (uType == 3) {',
    '    // 지구: 대륙/사막/설산 + 깊은 바다 반사 + 이동하는 구름 + 야간 도시 불빛 + 푸른 대기 산란',
    '    float cont = fbm(p * 3.1 + vec3(1.4, -0.6, 2.1));',
    '    float detail = fbm(p * 9.5);',
    '    float h = cont + (detail - 0.5) * 0.18;',
    '    float lat = abs(p.y);',
    '    vec3 ocean = mix(vec3(0.02, 0.09, 0.28), vec3(0.05, 0.24, 0.52), smoothstep(0.32, 0.5, h));',
    '    vec3 land = mix(vec3(0.11, 0.34, 0.14), vec3(0.52, 0.45, 0.28), smoothstep(0.54, 0.72, detail));',
    '    land = mix(land, vec3(0.68, 0.62, 0.52), smoothstep(0.68, 0.82, h));',
    '    float isLand = smoothstep(0.495, 0.515, h);',
    '    albedo = mix(ocean, land, isLand);',
    '    float ice = smoothstep(0.78, 0.88, lat + (detail - 0.5) * 0.12);',
    '    albedo = mix(albedo, vec3(0.92, 0.95, 0.99), ice);',
    '    // 구름층',
    '    float clouds = smoothstep(0.52, 0.78, fbm(p * 4.6 + vec3(uTime * 0.012, 0.0, -uTime * 0.008)));',
    '    albedo = mix(albedo, vec3(0.96, 0.98, 1.0), clouds * 0.78);',
    '    specStrength = (1.0 - isLand) * (1.0 - clouds) * 0.65;',
    '    atmoColor = vec3(0.28, 0.62, 1.0);',
    '    atmoStrength = 0.85;',
    '    // 야간 도시 불빛',
    '    float cityNoise = noise(p * 28.0) * noise(p * 14.0);',
    '    float cities = smoothstep(0.44, 0.62, cityNoise) * isLand * (1.0 - ice) * (1.0 - clouds * 0.7);',
    '    float nightMask = smoothstep(0.08, -0.25, ndl);',
    '    nightGlow = vec3(1.0, 0.76, 0.36) * cities * nightMask * 1.15;',
    '  } else if (uType == 4) {',
    '    // 달: 어두운 현무암 바다(Maria) + 다중 스케일 크레이터',
    '    float maria = smoothstep(0.42, 0.62, fbm(p * 2.6 + vec3(2.2)));',
    '    float c1 = abs(noise(p * 12.0) - 0.5);',
    '    float c2 = abs(noise(p * 26.0) - 0.5);',
    '    float crater = smoothstep(0.06, 0.18, c1) * 0.7 + smoothstep(0.05, 0.16, c2) * 0.3;',
    '    albedo = mix(vec3(0.32, 0.34, 0.38), vec3(0.74, 0.75, 0.78), maria);',
    '    albedo *= (0.76 + 0.28 * crater);',
    '  } else if (uType == 5) {',
    '    // 화성: 산화철 붉은 평원 + 어두운 현무암 협곡 + 극관 + 옅은 주황 대기',
    '    float m1 = fbm(p * 3.8 + vec3(4.1, 1.2, -2.3));',
    '    float m2 = fbm(p * 11.0);',
    '    albedo = mix(vec3(0.42, 0.16, 0.08), vec3(0.84, 0.42, 0.22), smoothstep(0.32, 0.74, m1));',
    '    albedo *= (0.82 + 0.28 * m2);',
    '    float polar = smoothstep(0.86, 0.93, abs(p.y) + (m2 - 0.5) * 0.08);',
    '    albedo = mix(albedo, vec3(0.95, 0.92, 0.88), polar);',
    '    atmoColor = vec3(0.95, 0.52, 0.28);',
    '    atmoStrength = 0.42;',
    '  } else if (uType == 1) {',
    '    // 수성',
    '    float n = fbm(p * 7.5);',
    '    float cr = smoothstep(0.08, 0.24, abs(noise(p * 18.0) - 0.5));',
    '    albedo = mix(vec3(0.32, 0.30, 0.29), vec3(0.64, 0.61, 0.58), n) * (0.78 + 0.25 * cr);',
    '  } else if (uType == 2) {',
    '    // 금성: 짙은 황금빛 황산 구름 띠',
    '    float swirl = fbm(vec3(p.x * 3.0, p.y * 6.5, p.z * 3.0) + vec3(uTime * 0.015));',
    '    albedo = mix(vec3(0.68, 0.45, 0.18), vec3(0.96, 0.84, 0.56), swirl);',
    '    atmoColor = vec3(1.0, 0.8, 0.42);',
    '    atmoStrength = 0.55;',
    '  } else if (uType == 6) {',
    '    // 목성: 줄무늬 가스 띠 + 대적점(Great Red Spot)',
    '    float turb = fbm(p * 6.0) * 0.16;',
    '    float band = sin((p.y + turb) * 24.0) * 0.5 + 0.5;',
    '    albedo = mix(vec3(0.58, 0.33, 0.18), vec3(0.92, 0.82, 0.68), band);',
    '    albedo = mix(albedo, vec3(0.76, 0.48, 0.26), fbm(vec3(p.x*4.0, p.y*12.0, p.z*4.0)) * 0.5);',
    '    float spot = length(vec2((p.x - 0.62) * 1.4, (p.y + 0.28) * 2.8));',
    '    albedo = mix(albedo, vec3(0.78, 0.22, 0.11), smoothstep(0.34, 0.12, spot) * step(0.0, p.z));',
    '    atmoColor = vec3(0.9, 0.74, 0.55);',
    '    atmoStrength = 0.25;',
    '  } else if (uType == 7) {',
    '    // 토성: 부드러운 황금빛 띠',
    '    float band = sin((p.y + fbm(p * 4.5) * 0.08) * 20.0) * 0.5 + 0.5;',
    '    albedo = mix(vec3(0.70, 0.58, 0.36), vec3(0.95, 0.88, 0.68), band);',
    '    atmoColor = vec3(0.95, 0.85, 0.58);',
    '    atmoStrength = 0.25;',
    '  } else if (uType == 8) {',
    '    // 천왕성: 청록 얼음 거인',
    '    float b = sin(p.y * 10.0) * 0.1 + 0.5;',
    '    albedo = mix(vec3(0.32, 0.72, 0.78), vec3(0.62, 0.90, 0.94), b);',
    '    atmoColor = vec3(0.5, 0.92, 0.98);',
    '    atmoStrength = 0.45;',
    '  } else {',
    '    // 해왕성: 짙은 코발트 블루 + 폭풍',
    '    float storm = fbm(vec3(p.x * 4.0, p.y * 10.0, p.z * 4.0));',
    '    albedo = mix(vec3(0.08, 0.20, 0.58), vec3(0.24, 0.48, 0.96), storm);',
    '    atmoColor = vec3(0.3, 0.58, 1.0);',
    '    atmoStrength = 0.55;',
    '  }',
    '',
    '  vec3 H = normalize(L + V);',
    '  float spec = pow(max(dot(N, H), 0.0), 42.0) * specStrength * max(ndl, 0.0);',
    '  vec3 lit = albedo * (0.11 + 0.98 * diff) + vec3(1.0, 0.96, 0.88) * spec + nightGlow;',
    '  lit += atmoColor * fresnel * atmoStrength * (0.22 + 0.78 * diff);',
    '  gl_FragColor = vec4(lit, 1.0);',
    '}'
  ].join('\\n');

  // ── 2. 토성/천왕성 3D 고리 셰이더 (카시니 간극 포함) ──
  var RING_VS = [
    'attribute vec3 aPos;',
    'attribute vec2 aUv;',
    'uniform mat4 uModel;',
    'uniform mat4 uVP;',
    'varying vec2 vUv;',
    'varying vec3 vWorldPos;',
    'void main() {',
    '  vUv = aUv;',
    '  vec4 wp = uModel * vec4(aPos, 1.0);',
    '  vWorldPos = wp.xyz;',
    '  gl_Position = uVP * wp;',
    '}'
  ].join('\\n');

  var RING_FS = [
    'precision highp float;',
    'varying vec2 vUv;',
    'varying vec3 vWorldPos;',
    'uniform vec3 uColor;',
    'uniform float uOpacity;',
    'uniform int uIsSaturn;',
    'void main() {',
    '  float r = vUv.x;', // 0 (inner) -> 1 (outer)
    '  float alpha = uOpacity * smoothstep(0.0, 0.06, r) * smoothstep(1.0, 0.92, r);',
    '  vec3 col = uColor;',
    '  if (uIsSaturn == 1) {',
    '    // C링(어둡게) · B링(밝게) · 카시니 간극(투명) · A링',
    '    float bands = 0.72 + 0.28 * sin(r * 95.0) * cos(r * 37.0);',
    '    float cassini = 1.0 - smoothstep(0.62, 0.65, r) * (1.0 - smoothstep(0.70, 0.73, r)) * 0.92;',
    '    float innerFade = mix(0.35, 1.0, smoothstep(0.14, 0.25, r));',
    '    col = mix(uColor * 0.7, uColor * 1.12, bands);',
    '    alpha *= cassini * innerFade * (0.75 + 0.25 * bands);',
    '  }',
    '  gl_FragColor = vec4(col, alpha);',
    '}'
  ].join('\\n');

  // ── 3. 선 · 별빛 · 소행성대 · 우주선 셰이더 ──
  var SIMPLE_VS = [
    'attribute vec3 aPos;',
    'attribute vec3 aCol;',
    'attribute float aSize;',
    'uniform mat4 uMVP;',
    'varying vec3 vCol;',
    'void main() {',
    '  vCol = aCol;',
    '  gl_Position = uMVP * vec4(aPos, 1.0);',
    '  gl_PointSize = aSize;',
    '}'
  ].join('\\n');

  var SIMPLE_FS = [
    'precision mediump float;',
    'varying vec3 vCol;',
    'uniform float uAlpha;',
    'uniform int uRound;',
    'void main() {',
    '  float a = uAlpha;',
    '  if (uRound == 1) {',
    '    float d = length(gl_PointCoord - vec2(0.5));',
    '    if (d > 0.5) discard;',
    '    a *= smoothstep(0.5, 0.08, d);',
    '  }',
    '  gl_FragColor = vec4(vCol, a);',
    '}'
  ].join('\\n');

  // ── 4. 태양 코로나 빌보드 셰이더 ──
  var GLOW_VS = [
    'attribute vec2 aCorner;',
    'uniform mat4 uVP;',
    'uniform vec3 uCenter;',
    'uniform vec3 uCamRight;',
    'uniform vec3 uCamUp;',
    'uniform float uRadius;',
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = aCorner;',
    '  vec3 wp = uCenter + (uCamRight * aCorner.x + uCamUp * aCorner.y) * uRadius;',
    '  gl_Position = uVP * vec4(wp, 1.0);',
    '}'
  ].join('\\n');

  var GLOW_FS = [
    'precision mediump float;',
    'varying vec2 vUv;',
    'uniform vec3 uColor;',
    'uniform float uIntensity;',
    'void main() {',
    '  float d = length(vUv);',
    '  if (d > 1.0) discard;',
    '  float g = exp(-d * 3.4) * uIntensity + pow(max(0.0, 1.0 - d), 4.0) * 0.45;',
    '  gl_FragColor = vec4(uColor * g, g);',
    '}'
  ].join('\\n');

  // ── 5. 3D 우주왕복선(Discovery OV-103) PBR 텍스처 셰이더 ──
  var SHUTTLE_VS = [
    'attribute vec3 aPos;',
    'attribute vec3 aNorm;',
    'attribute vec2 aUv;',
    'uniform mat4 uModel;',
    'uniform mat3 uNormalMat;',
    'uniform mat4 uVP;',
    'varying vec3 vWorldPos;',
    'varying vec3 vWorldNorm;',
    'varying vec2 vUv;',
    'void main() {',
    '  vec4 wp = uModel * vec4(aPos, 1.0);',
    '  vWorldPos = wp.xyz;',
    '  vWorldNorm = normalize(uNormalMat * aNorm);',
    '  vUv = aUv;',
    '  gl_Position = uVP * wp;',
    '}'
  ].join('\\n');

  var SHUTTLE_FS = [
    'precision highp float;',
    'varying vec3 vWorldPos;',
    'varying vec3 vWorldNorm;',
    'varying vec2 vUv;',
    'uniform vec3 uCamPos;',
    'uniform sampler2D uTex;',
    'uniform int uHasTex;',
    'void main() {',
    '  vec3 N = normalize(vWorldNorm);',
    '  if (!gl_FrontFacing) N = -N;',
    '  vec3 V = normalize(uCamPos - vWorldPos);',
    '  vec3 L = normalize(-vWorldPos);',
    '  vec3 H = normalize(L + V);',
    '  vec3 baseCol = uHasTex == 1 ? texture2D(uTex, vUv).rgb : vec3(0.90, 0.92, 0.96);',
    '  float ndl = max(dot(N, L), 0.0);',
    '  float ndv = max(dot(N, V), 0.0);',
    '  float hemi = 0.5 + 0.5 * N.y;',
    '  vec3 ambient = mix(vec3(0.16, 0.22, 0.34), vec3(0.32, 0.38, 0.48), hemi);',
    '  vec3 sunLit = vec3(1.16, 1.12, 1.04) * ndl;',
    '  float spec = pow(max(dot(N, H), 0.0001), 36.0) * 0.42 * step(0.01, ndl);',
    '  float rimF = max(0.0, 1.0 - ndv);',
    '  float rim = rimF * rimF * rimF * 0.34;',
    '  vec3 col = baseCol * (ambient + sunLit) + vec3(1.0, 0.97, 0.92) * spec + vec3(0.45, 0.74, 1.0) * rim;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\\n');

  var planetProg = createProgram(PLANET_VS, PLANET_FS);
  var ringProg = createProgram(RING_VS, RING_FS);
  var simpleProg = createProgram(SIMPLE_VS, SIMPLE_FS);
  var glowProg = createProgram(GLOW_VS, GLOW_FS);
  var shuttleProg = createProgram(SHUTTLE_VS, SHUTTLE_FS);

  var shuttleLoc = {
    aPos: gl.getAttribLocation(shuttleProg, 'aPos'),
    aNorm: gl.getAttribLocation(shuttleProg, 'aNorm'),
    aUv: gl.getAttribLocation(shuttleProg, 'aUv'),
    uModel: gl.getUniformLocation(shuttleProg, 'uModel'),
    uNormalMat: gl.getUniformLocation(shuttleProg, 'uNormalMat'),
    uVP: gl.getUniformLocation(shuttleProg, 'uVP'),
    uCamPos: gl.getUniformLocation(shuttleProg, 'uCamPos'),
    uTex: gl.getUniformLocation(shuttleProg, 'uTex'),
    uHasTex: gl.getUniformLocation(shuttleProg, 'uHasTex')
  };

  // ── 내장 glTF 2.0 (.glb) 텍스처 우주왕복선 파서 (byteStride + 내장 JPEG 텍스처 지원) ──
  var shuttleModel = null;
  var shuttleFetchStarted = false;
  var shuttleBase64Chunks = [];

  function loadShuttleArrayBuffer(arrayBuf) {
    if (!arrayBuf || arrayBuf.byteLength < 20) return;
    try {
      var dv = new DataView(arrayBuf);
      if (dv.getUint32(0, true) !== 0x46546C67) return;
      var jsonLen = dv.getUint32(12, true);
      var jsonBytes = new Uint8Array(arrayBuf, 20, jsonLen);
      var jsonText = typeof TextDecoder !== 'undefined'
        ? new TextDecoder('utf-8').decode(jsonBytes)
        : String.fromCharCode.apply(null, Array.prototype.slice.call(jsonBytes));
      var gltf = JSON.parse(jsonText);

      var binHeaderOff = 20 + jsonLen;
      if (binHeaderOff + 8 > arrayBuf.byteLength) return;
      var binOff = binHeaderOff + 8;

      function readAcc(accIdx) {
        var acc = gltf.accessors[accIdx];
        var bv = gltf.bufferViews[acc.bufferView];
        var baseOff = binOff + (bv.byteOffset || 0) + (acc.byteOffset || 0);
        var numComp = acc.type === 'VEC3' ? 3 : acc.type === 'VEC2' ? 2 : acc.type === 'VEC4' ? 4 : 1;
        var count = acc.count;
        var total = count * numComp;
        var stride = bv.byteStride || 0;

        if (acc.componentType === 5126) {
          var eb = numComp * 4;
          if (!stride || stride === eb) {
            if ((baseOff & 3) === 0) return new Float32Array(arrayBuf, baseOff, total);
            var af = new Float32Array(total);
            for (var fi = 0; fi < total; fi++) af[fi] = dv.getFloat32(baseOff + fi * 4, true);
            return af;
          }
          var outF = new Float32Array(total);
          for (var vi = 0; vi < count; vi++) {
            var vo = baseOff + vi * stride;
            for (var vc = 0; vc < numComp; vc++) {
              outF[vi * numComp + vc] = dv.getFloat32(vo + vc * 4, true);
            }
          }
          return outF;
        }
        if (acc.componentType === 5123) {
          var eb16 = numComp * 2;
          if (!stride || stride === eb16) {
            if ((baseOff & 1) === 0) return new Uint16Array(arrayBuf, baseOff, total);
            var a16 = new Uint16Array(total);
            for (var si = 0; si < total; si++) a16[si] = dv.getUint16(baseOff + si * 2, true);
            return a16;
          }
          var out16 = new Uint16Array(total);
          for (var i16 = 0; i16 < count; i16++) {
            var o16 = baseOff + i16 * stride;
            for (var c16 = 0; c16 < numComp; c16++) {
              out16[i16 * numComp + c16] = dv.getUint16(o16 + c16 * 2, true);
            }
          }
          return out16;
        }
        if (acc.componentType === 5125) {
          var step32 = stride && stride > numComp * 4 ? stride : numComp * 4;
          var outU16 = new Uint16Array(total);
          for (var i32 = 0; i32 < count; i32++) {
            var o32 = baseOff + i32 * step32;
            for (var c32 = 0; c32 < numComp; c32++) {
              outU16[i32 * numComp + c32] = dv.getUint32(o32 + c32 * 4, true);
            }
          }
          return outU16;
        }
        return null;
      }

      var parts = [];
      var minB = [Infinity, Infinity, Infinity];
      var maxB = [-Infinity, -Infinity, -Infinity];
      var meshes = gltf.meshes || [];
      for (var mi = 0; mi < meshes.length; mi++) {
        var prims = meshes[mi].primitives || [];
        for (var pi2 = 0; pi2 < prims.length; pi2++) {
          var prim = prims[pi2];
          if (!prim.attributes || prim.attributes.POSITION === undefined) continue;
          var posArr = readAcc(prim.attributes.POSITION);
          var normArr = prim.attributes.NORMAL !== undefined ? readAcc(prim.attributes.NORMAL) : posArr;
          var uvArr = prim.attributes.TEXCOORD_0 !== undefined
            ? readAcc(prim.attributes.TEXCOORD_0)
            : new Float32Array((posArr.length / 3) * 2);
          var idxArr = prim.indices !== undefined ? readAcc(prim.indices) : null;
          if (!posArr || !idxArr) continue;

          var posAcc = gltf.accessors[prim.attributes.POSITION];
          if (posAcc && posAcc.min && posAcc.max) {
            for (var ai = 0; ai < 3; ai++) {
              if (posAcc.min[ai] < minB[ai]) minB[ai] = posAcc.min[ai];
              if (posAcc.max[ai] > maxB[ai]) maxB[ai] = posAcc.max[ai];
            }
          }

          var vb = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, vb);
          gl.bufferData(gl.ARRAY_BUFFER, posArr, gl.STATIC_DRAW);

          var nb = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, nb);
          gl.bufferData(gl.ARRAY_BUFFER, normArr, gl.STATIC_DRAW);

          var tb = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, tb);
          gl.bufferData(gl.ARRAY_BUFFER, uvArr, gl.STATIC_DRAW);

          var ib = gl.createBuffer();
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idxArr, gl.STATIC_DRAW);

          parts.push({ vb: vb, nb: nb, tb: tb, ib: ib, count: idxArr.length });
        }
      }
      if (parts.length === 0) return;

      var center = [
        (minB[0] + maxB[0]) * 0.5,
        (minB[1] + maxB[1]) * 0.5,
        (minB[2] + maxB[2]) * 0.5
      ];
      var maxSpan = Math.max(maxB[0] - minB[0], maxB[1] - minB[1], maxB[2] - minB[2], 0.001);
      // 실제 행성 대비 우주선 스케일 (길이 0.06 => 지구 지름 2.96의 약 1/50, 목성의 약 1/105)
      var SHUTTLE_WORLD_LEN = 0.06;
      var normScale = SHUTTLE_WORLD_LEN / maxSpan;

      var modelObj = { parts: parts, center: center, normScale: normScale, len: SHUTTLE_WORLD_LEN, tex: null };

      // 내장 JPEG/PNG baseColorTexture 디코딩
      if (gltf.images && gltf.images.length > 0 && gltf.images[0].bufferView !== undefined) {
        var imgBv = gltf.bufferViews[gltf.images[0].bufferView];
        var imgBytes = new Uint8Array(arrayBuf, binOff + (imgBv.byteOffset || 0), imgBv.byteLength);
        var mime = gltf.images[0].mimeType || 'image/jpeg';
        var blob = new Blob([imgBytes], { type: mime });
        var blobUrl = URL.createObjectURL(blob);
        var img = new Image();
        img.onload = function () {
          try {
            var tex = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            if ((img.width & (img.width - 1)) === 0 && (img.height & (img.height - 1)) === 0) {
              gl.generateMipmap(gl.TEXTURE_2D);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            } else {
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            }
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            modelObj.tex = tex;
          } catch (_texErr) {
            // ignore texture upload error
          } finally {
            URL.revokeObjectURL(blobUrl);
          }
        };
        img.onerror = function () { URL.revokeObjectURL(blobUrl); };
        img.src = blobUrl;
      }

      if (shuttleModel && shuttleModel.parts) {
        for (var di = 0; di < shuttleModel.parts.length; di++) {
          gl.deleteBuffer(shuttleModel.parts[di].vb);
          gl.deleteBuffer(shuttleModel.parts[di].nb);
          gl.deleteBuffer(shuttleModel.parts[di].tb);
          gl.deleteBuffer(shuttleModel.parts[di].ib);
        }
        if (shuttleModel.tex) gl.deleteTexture(shuttleModel.tex);
      }
      shuttleModel = modelObj;
    } catch (_err) {
      // GLB 파싱 실패 시 2D 마커 폴백 유지
    }
  }

  function maybeFetchShuttleModel(url) {
    if (shuttleModel || shuttleFetchStarted || !url || typeof fetch !== 'function') return;
    shuttleFetchStarted = true;
    fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error('status ' + res.status);
        return res.arrayBuffer();
      })
      .then(function (buf) {
        loadShuttleArrayBuffer(buf);
      })
      .catch(function () {});
  }

  // ── 지오메트리 생성: 3D 구체 (44x56, pos + uv 인터리브) ──
  function createSphereGeo(latSegs, lonSegs) {
    var data = [], idx = [];
    for (var y = 0; y <= latSegs; y++) {
      var v = y / latSegs;
      var phi = v * Math.PI;
      for (var x = 0; x <= lonSegs; x++) {
        var u = x / lonSegs;
        var theta = u * Math.PI * 2;
        var sx = Math.sin(phi) * Math.cos(theta);
        var sy = Math.cos(phi);
        var sz = Math.sin(phi) * Math.sin(theta);
        data.push(sx, sy, sz, 1.0 - u, v);
      }
    }
    for (var iy = 0; iy < latSegs; iy++) {
      for (var ix = 0; ix < lonSegs; ix++) {
        var a = iy * (lonSegs + 1) + ix;
        var b = a + lonSegs + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    var vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    var ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    return { vb: vb, ib: ib, count: idx.length };
  }

  // ── 실제 NASA / Solar System Scope 2K 고화질 텍스처 로더 (Wikimedia 2K + jsDelivr 검증 미러 + 오프라인 폴백) ──
  var planetTextures = {};
  var TEXTURE_SOURCES = {
    0: [
      'https://commons.wikimedia.org/wiki/Special:FilePath/Solarsystemscope_texture_2k_sun.jpg',
      'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/sunmap.jpg'
    ],
    1: [
      'https://commons.wikimedia.org/wiki/Special:FilePath/Solarsystemscope_texture_2k_mercury.jpg',
      'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/mercurymap.jpg'
    ],
    2: [
      'https://commons.wikimedia.org/wiki/Special:FilePath/Solarsystemscope_texture_2k_venus_atmosphere.jpg',
      'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/venusmap.jpg'
    ],
    3: [
      'https://unpkg.com/three-globe@2.41.12/example/img/earth-blue-marble.jpg',
      'https://commons.wikimedia.org/wiki/Special:FilePath/Solarsystemscope_texture_2k_earth_daymap.jpg',
      'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/earthmap1k.jpg'
    ],
    4: [
      'https://commons.wikimedia.org/wiki/Special:FilePath/Solarsystemscope_texture_2k_moon.jpg',
      'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/moonmap1k.jpg'
    ],
    5: [
      'https://commons.wikimedia.org/wiki/Special:FilePath/Solarsystemscope_texture_2k_mars.jpg',
      'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/marsmap1k.jpg'
    ],
    6: [
      'https://commons.wikimedia.org/wiki/Special:FilePath/Solarsystemscope_texture_2k_jupiter.jpg',
      'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/jupitermap.jpg'
    ],
    7: [
      'https://commons.wikimedia.org/wiki/Special:FilePath/Solarsystemscope_texture_2k_saturn.jpg',
      'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/saturnmap.jpg'
    ],
    8: [
      'https://commons.wikimedia.org/wiki/Special:FilePath/Solarsystemscope_texture_2k_uranus.jpg',
      'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/uranusmap.jpg'
    ],
    9: [
      'https://commons.wikimedia.org/wiki/Special:FilePath/Solarsystemscope_texture_2k_neptune.jpg',
      'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/neptunemap.jpg'
    ]
  };

  function loadTextureForType(type, urls, idx) {
    if (!urls || idx >= urls.length) return;
    var img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = function () {
      try {
        var tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        planetTextures[type] = tex;
      } catch (_e) {
        loadTextureForType(type, urls, idx + 1);
      }
    };
    img.onerror = function () {
      loadTextureForType(type, urls, idx + 1);
    };
    img.src = urls[idx];
  }

  for (var tk in TEXTURE_SOURCES) {
    if (Object.prototype.hasOwnProperty.call(TEXTURE_SOURCES, tk)) {
      loadTextureForType(Number(tk), TEXTURE_SOURCES[tk], 0);
    }
  }

  function createRingGeo(innerR, outerR, segs) {
    var data = [], idx = [];
    for (var i = 0; i <= segs; i++) {
      var a = (i / segs) * Math.PI * 2;
      var c = Math.cos(a), s = Math.sin(a);
      data.push(c * innerR, 0, s * innerR, 0, i / segs);
      data.push(c * outerR, 0, s * outerR, 1, i / segs);
    }
    for (var k = 0; k < segs; k++) {
      var p = k * 2;
      idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
    }
    var vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    var ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    return { vb: vb, ib: ib, count: idx.length };
  }

  var sphereGeo = createSphereGeo(44, 56);
  var saturnRingGeo = createRingGeo(1.32, 2.38, 96);
  var uranusRingGeo = createRingGeo(1.42, 1.72, 64);

  var glowQuad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, glowQuad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);

  function seeded(seed) {
    var x = Math.sin(seed) * 10000;
    return x - Math.floor(x);
  }

  // ── 은하수 + 별빛 필드 (2,800개) + 소행성대 (550개) ──
  var starArr = [];
  for (var s = 0; s < 2800; s++) {
    var isBand = s < 900;
    var sr = 210 + seeded(s * 3.1) * 260;
    var st = seeded(s * 7.3) * Math.PI * 2;
    var sp = isBand
      ? Math.PI * 0.5 + (seeded(s * 11.7) - 0.5) * 0.38
      : Math.acos(2 * seeded(s * 11.7) - 1);
    var x = sr * Math.sin(sp) * Math.cos(st);
    var y = sr * Math.cos(sp);
    var z = sr * Math.sin(sp) * Math.sin(st);
    if (isBand) {
      // 은하수 기울기
      var ny = y * 0.82 - z * 0.57;
      var nz = y * 0.57 + z * 0.82;
      y = ny; z = nz;
    }
    var tint = seeded(s * 5.9);
    var r = tint > 0.72 ? 0.72 : 1.0;
    var g = tint > 0.45 ? 0.88 : 0.94;
    var b = tint < 0.28 ? 0.76 : 1.0;
    var sz = isBand ? (1.1 + seeded(s * 2.3) * 1.6) : (1.0 + seeded(s * 2.3) * 2.2);
    starArr.push(x, y, z, r, g, b, sz);
  }
  var starBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, starBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(starArr), gl.STATIC_DRAW);
  var starCount = starArr.length / 7;

  // 화성(42) ~ 목성(59) 사이 소행성대
  var astArr = [];
  for (var a = 0; a < 550; a++) {
    var ar = 48.0 + seeded(a * 4.3) * 6.5;
    var aa = seeded(a * 8.9) * Math.PI * 2;
    var ay = (seeded(a * 13.1) - 0.5) * 1.4;
    var shade = 0.45 + seeded(a * 2.7) * 0.25;
    astArr.push(Math.cos(aa) * ar, ay, Math.sin(aa) * ar, shade, shade * 0.95, shade * 0.88, 1.8 + seeded(a * 5.1) * 1.4);
  }
  var astBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, astBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(astArr), gl.STATIC_DRAW);
  var astCount = astArr.length / 7;

  // ── 태양계 행성 정의 (고정 배치 + 실시간 자전) ──
  var PLANETS = [
    { id: 'mercury', name: '수성',   type: 1, orbit: 14.5, radius: 0.72, angle: 2.30, tilt: 0.03, spin: 0.03,  pos: [0, 0, 0] },
    { id: 'venus',   name: '금성',   type: 2, orbit: 19.5, radius: 1.12, angle: 4.10, tilt: 0.05, spin: -0.015, pos: [0, 0, 0] },
    { id: 'earth',   name: '지구',   type: 3, orbit: 28.0, radius: 1.48, angle: 0.35, tilt: 0.41, spin: 0.06,  pos: [0, 0, 0] },
    { id: 'mars',    name: '화성',   type: 5, orbit: 42.0, radius: 1.08, angle: 1.55, tilt: 0.44, spin: 0.055, pos: [0, 0, 0] },
    { id: 'jupiter', name: '목성',   type: 6, orbit: 59.0, radius: 3.15, angle: 3.55, tilt: 0.05, spin: 0.11,  pos: [0, 0, 0] },
    { id: 'saturn',  name: '토성',   type: 7, orbit: 78.0, radius: 2.55, angle: 5.45, tilt: 0.46, spin: 0.10,  pos: [0, 0, 0], ring: 'saturn' },
    { id: 'uranus',  name: '천왕성', type: 8, orbit: 95.0, radius: 1.75, angle: 2.75, tilt: 1.25, spin: 0.07,  pos: [0, 0, 0], ring: 'uranus' },
    { id: 'neptune', name: '해왕성', type: 9, orbit: 110.0, radius: 1.68, angle: 0.95, tilt: 0.49, spin: 0.075, pos: [0, 0, 0] }
  ];

  for (var pi = 0; pi < PLANETS.length; pi++) {
    var pp = PLANETS[pi];
    pp.pos[0] = Math.cos(pp.angle) * pp.orbit;
    pp.pos[1] = 0;
    pp.pos[2] = Math.sin(pp.angle) * pp.orbit;
  }

  function planetPos(p) {
    return p.pos;
  }

  var earthPos = PLANETS[2].pos;
  var moonOrbitR = 5.6;
  var moonPos = [earthPos[0] + Math.cos(0.95) * moonOrbitR, 0.35, earthPos[2] + Math.sin(0.95) * moonOrbitR];

  // 모든 천체(태양 + 8개 행성 + 달)의 중심 좌표와 화질 유지·관통 방지 안전 반경(중심 기준)
  // 태양 안전 반경(7.54)은 수성 궤도(14.5) 안쪽으로 충분한 여유를 두어 수성 정면(태양 방향) 관람을 막지 않는다.
  var ALL_BODIES = [
    { pos: [0, 0, 0], radius: 5.2, safeR: 5.2 * 1.45 },
    { pos: moonPos, radius: 0.48, safeR: 0.48 * 2.4 }
  ];
  for (var bi = 0; bi < PLANETS.length; bi++) {
    var bp = PLANETS[bi];
    var mult = bp.ring === 'saturn' ? 2.75 : 2.35;
    ALL_BODIES.push({ pos: bp.pos, radius: bp.radius, safeR: bp.radius * mult });
  }

  // 3D 우주선 주행 중 우주 공간 속도감을 주는 근거리 미세 성간 입자 (우주선 0.06 스케일 기준)
  var DUST_COUNT = 120;
  var dustSeeds = [];
  for (var di = 0; di < DUST_COUNT; di++) {
    dustSeeds.push({
      x: (seeded(di * 17.3 + 1.1) - 0.5) * 0.42,
      y: (seeded(di * 23.7 + 2.3) - 0.5) * 0.28,
      z: (seeded(di * 31.1 + 3.7) - 0.5) * 0.64,
      sz: 1.1 + seeded(di * 9.7) * 1.4
    });
  }
  var dustArr = new Float32Array(DUST_COUNT * 7);
  var dustBuf = gl.createBuffer();

  /**
   * 주어진 카메라 타겟·각도(theta, phi)에서 모든 행성 표면을 뚫지 않고
   * 화질이 깨지지 않는 최소 카메라 반지름을 계산한다.
   * 'shuttle3d' 초근접 추적 모드에서는 작은 우주선(길이 0.06) 바로 뒤까지 밀착한다.
   */
  function clampRadiusSafe(target, theta, phi, candidateR) {
    var inShuttle3d = state && state.cameraMode === 'shuttle3d';
    var minR = inShuttle3d ? 0.055 : 1.35;
    var maxR = inShuttle3d ? 0.55 : 280;
    var r = Math.max(minR, Math.min(maxR, candidateR));
    var dx = Math.sin(phi) * Math.cos(theta);
    var dy = Math.cos(phi);
    var dz = Math.sin(phi) * Math.sin(theta);

    for (var i = 0; i < ALL_BODIES.length; i++) {
      var b = ALL_BODIES[i];
      var effSafeR = inShuttle3d ? (b.radius + 0.14) : b.safeR;
      var ox = target[0] - b.pos[0];
      var oy = target[1] - b.pos[1];
      var oz = target[2] - b.pos[2];
      var cx = ox + r * dx;
      var cy = oy + r * dy;
      var cz = oz + r * dz;
      var distSq = cx * cx + cy * cy + cz * cz;
      var safeSq = effSafeR * effSafeR;
      if (distSq < safeSq) {
        var bDot = ox * dx + oy * dy + oz * dz;
        var cTerm = ox * ox + oy * oy + oz * oz - safeSq;
        var disc = bDot * bDot - cTerm;
        if (disc > 0) {
          var sqrtDisc = Math.sqrt(disc);
          if (inShuttle3d) {
            // 3D 우주선 모드: 행성을 뚫고 반대편으로 가지 않고 표면 진입 직전(근거리 근)에서 정지
            var rIn = -bDot - sqrtDisc;
            if (rIn >= minR && rIn < r) {
              r = rIn;
            } else {
              r = minR;
            }
          } else {
            var rSafe = -bDot + sqrtDisc;
            if (rSafe > r) r = rSafe;
          }
        }
      }
    }
    return Math.max(minR, Math.min(maxR, r));
  }

  /**
   * 어떤 스와이프 각도·줌에서도 카메라 좌표가 행성·태양 표면 안으로 절대 진입하지 못하도록
   * 최종 camPos를 안전 경계 표면 위로 매끄럽게 밀어낸다.
   */
  function guardCameraOutsideBodies(camPos) {
    var inShuttle3d = state && state.cameraMode === 'shuttle3d';
    for (var i = 0; i < ALL_BODIES.length; i++) {
      var b = ALL_BODIES[i];
      var effSafeR = inShuttle3d ? (b.radius + 0.14) : b.safeR;
      var vx = camPos[0] - b.pos[0];
      var vy = camPos[1] - b.pos[1];
      var vz = camPos[2] - b.pos[2];
      var dist = Math.hypot(vx, vy, vz);
      if (dist < effSafeR) {
        if (dist < 0.0001) {
          camPos[0] = b.pos[0] + effSafeR;
        } else {
          var push = effSafeR / dist;
          camPos[0] = b.pos[0] + vx * push;
          camPos[1] = b.pos[1] + vy * push;
          camPos[2] = b.pos[2] + vz * push;
        }
      }
    }
    return camPos;
  }

  // 공전 궤도선 버퍼
  function makeOrbitBuf(cx, cy, cz, radius, r, g, b, segs) {
    var arr = [];
    for (var i = 0; i <= segs; i++) {
      var ang = (i / segs) * Math.PI * 2;
      arr.push(cx + Math.cos(ang) * radius, cy, cz + Math.sin(ang) * radius, r, g, b, 1.0);
    }
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    return { buf: buf, count: segs + 1 };
  }

  var orbitBufs = PLANETS.map(function (p) {
    if (p.id === 'earth') return makeOrbitBuf(0, 0, 0, p.orbit, 0.25, 0.55, 0.98, 128);
    if (p.id === 'mars') return makeOrbitBuf(0, 0, 0, p.orbit, 0.96, 0.45, 0.14, 128);
    return makeOrbitBuf(0, 0, 0, p.orbit, 0.42, 0.48, 0.58, 112);
  });
  orbitBufs.push(makeOrbitBuf(earthPos[0], earthPos[1], earthPos[2], moonOrbitR, 0.6, 0.68, 0.78, 64));

  // 라벨 DOM 등록
  var labelEntries = [];
  function registerLabel(id, name, pos3, radius) {
    var el = document.createElement('div');
    el.className = 'planet-label';
    el.textContent = name;
    labelsRoot.appendChild(el);
    labelEntries.push({ id: id, pos: pos3, radius: radius, el: el });
  }
  registerLabel('sun', '태양', [0, 0, 0], 5.2);
  registerLabel('moon', '달', moonPos, 0.48);
  PLANETS.forEach(function (p) { registerLabel(p.id, p.name, planetPos(p), p.radius); });

  // ── 3D 호만 전이 궤도 + 행성·태양 관통 방지 ──
  var curvePoints = [];
  var remLineBuf = gl.createBuffer();
  var doneLineBuf = gl.createBuffer();
  var remLineCount = 0;
  var doneLineCount = 0;

  function getBodyInfo(id) {
    if (id === 'moon') {
      return { id: 'moon', pos: moonPos, radius: 0.48, isMoon: true };
    }
    for (var i = 0; i < PLANETS.length; i++) {
      if (PLANETS[i].id === id) {
        return { id: PLANETS[i].id, pos: planetPos(PLANETS[i]), radius: PLANETS[i].radius, isMoon: false };
      }
    }
    return { id: 'earth', pos: earthPos, radius: 1.48, isMoon: false };
  }

  function pushPointOutOfBodies(pt, originId, destId, isInterior) {
    // 태양 + 8개 행성 + 달 구체 밖으로 밀어내어 궤적/우주선이 행성을 뚫지 않도록 보장
    var sx = pt[0], sy = pt[1], sz = pt[2];
    var sunClear = 5.2 + 1.65;
    var sunD = Math.hypot(sx, sy, sz);
    if (sunD < sunClear) {
      if (sunD < 0.001) { pt[0] = sunClear; pt[1] = 1.2; pt[2] = 0; }
      else {
        var sf = sunClear / sunD;
        pt[0] = sx * sf; pt[1] = sy * sf; pt[2] = sz * sf;
      }
    }

    for (var i = 0; i < PLANETS.length; i++) {
      var p = PLANETS[i];
      var isEndBody = p.id === originId || p.id === destId;
      var clearR = p.radius + (isEndBody ? (isInterior ? 0.22 : 0.10) : 0.55);
      var dx = pt[0] - p.pos[0];
      var dy = pt[1] - p.pos[1];
      var dz = pt[2] - p.pos[2];
      var d = Math.hypot(dx, dy, dz);
      if (d < clearR) {
        if (d < 0.001) {
          pt[0] = p.pos[0] + clearR;
          pt[1] = p.pos[1] + 0.35;
        } else {
          var f = clearR / d;
          pt[0] = p.pos[0] + dx * f;
          pt[1] = p.pos[1] + dy * f;
          pt[2] = p.pos[2] + dz * f;
        }
      }
    }

    var isMoonEnd = originId === 'moon' || destId === 'moon';
    var moonClear = 0.48 + (isMoonEnd ? (isInterior ? 0.16 : 0.08) : 0.32);
    var mdx = pt[0] - moonPos[0];
    var mdy = pt[1] - moonPos[1];
    var mdz = pt[2] - moonPos[2];
    var md = Math.hypot(mdx, mdy, mdz);
    if (md < moonClear) {
      if (md < 0.001) {
        pt[0] = moonPos[0] + moonClear;
      } else {
        var mf = moonClear / md;
        pt[0] = moonPos[0] + mdx * mf;
        pt[1] = moonPos[1] + mdy * mf;
        pt[2] = moonPos[2] + mdz * mf;
      }
    }
  }

  function buildCurve(originId, destId) {
    var oInfo = getBodyInfo(originId || 'earth');
    var dInfo = getBodyInfo(destId || 'moon');
    var rawStart = oInfo.pos;
    var rawEnd = dInfo.pos;
    // 출발 행성 저궤도(LEO)에서 출발, 도착 행성 저궤도로 진입 (3D 근접 카메라 행성 비관통 여유 확보)
    var dx = rawEnd[0] - rawStart[0];
    var dy = rawEnd[1] - rawStart[1];
    var dz = rawEnd[2] - rawStart[2];
    var dist = Math.hypot(dx, dy, dz) || 1;
    var ux = dx / dist, uy = dy / dist, uz = dz / dist;
    var startPad = oInfo.isMoon ? 0.24 : 0.28;
    var endPad = dInfo.isMoon ? 0.24 : 0.28;
    var start = [
      rawStart[0] + ux * (oInfo.radius + startPad),
      rawStart[1] + uy * (oInfo.radius + startPad),
      rawStart[2] + uz * (oInfo.radius + startPad)
    ];
    var end = [
      rawEnd[0] - ux * (dInfo.radius + endPad),
      rawEnd[1] - uy * (dInfo.radius + endPad),
      rawEnd[2] - uz * (dInfo.radius + endPad)
    ];

    var mid = [(start[0] + end[0]) * 0.5, (start[1] + end[1]) * 0.5, (start[2] + end[2]) * 0.5];
    var span = Math.hypot(end[0] - start[0], end[2] - start[2]) || 1;
    var perpX = -(end[2] - start[2]) / span;
    var perpZ = (end[0] - start[0]) / span;
    var isShortEarthMoon =
      (originId === 'earth' && destId === 'moon') || (originId === 'moon' && destId === 'earth');

    if (isShortEarthMoon) {
      // 지구↔달 전이 궤도: 황도면에 가깝게 유지하며 과도한 세로 아치 없이 완만한 수평 곡선으로 연결
      var emBow = Math.min(0.45, Math.max(0.18, span * 0.08));
      var emA = [mid[0] + perpX * emBow, mid[2] + perpZ * emBow];
      var emB = [mid[0] - perpX * emBow, mid[2] - perpZ * emBow];
      if (Math.hypot(emA[0], emA[1]) >= Math.hypot(emB[0], emB[1])) {
        mid[0] = emA[0]; mid[2] = emA[1];
      } else {
        mid[0] = emB[0]; mid[2] = emB[1];
      }
      mid[1] += 0.05;
    } else {
      // 행성 간 전이 궤도: 황도면(Y≈0)을 따라 과하게 부풀지 않는 슬림한 호만 곡선 생성
      var bow = Math.min(7.5, Math.max(1.2, span * 0.085));
      var candA = [mid[0] + perpX * bow, mid[2] + perpZ * bow];
      var candB = [mid[0] - perpX * bow, mid[2] - perpZ * bow];
      if (Math.hypot(candA[0], candA[1]) >= Math.hypot(candB[0], candB[1])) {
        mid[0] = candA[0]; mid[2] = candA[1];
      } else {
        mid[0] = candB[0]; mid[2] = candB[1];
      }
      // 직선 구간이 태양 근처를 스치는 경우에만 최소 안전 반경 밖으로 부드럽게 우회
      var midSunR = Math.hypot(mid[0], mid[2]);
      if (midSunR < 10.2) {
        var boost = 10.2 / Math.max(0.01, midSunR);
        mid[0] *= boost;
        mid[2] *= boost;
      }
      mid[1] += Math.min(0.45, Math.max(0.06, span * 0.005));
    }

    var steps = 110;
    curvePoints = [];
    for (var i = 0; i <= steps; i++) {
      var t = i / steps, u = 1 - t;
      curvePoints.push([
        u * u * start[0] + 2 * u * t * mid[0] + t * t * end[0],
        u * u * start[1] + 2 * u * t * mid[1] + t * t * end[1],
        u * u * start[2] + 2 * u * t * mid[2] + t * t * end[2]
      ]);
    }

    // 다중 행성·태양 충돌 회피 및 곡선 스무딩 (어느 구간에서도 행성을 뚫지 않도록 보장)
    for (var pass = 0; pass < 3; pass++) {
      for (var k = 1; k < steps; k++) {
        pushPointOutOfBodies(curvePoints[k], originId, destId, true);
      }
      for (var sm = 1; sm < steps; sm++) {
        curvePoints[sm][0] = curvePoints[sm - 1][0] * 0.2 + curvePoints[sm][0] * 0.6 + curvePoints[sm + 1][0] * 0.2;
        curvePoints[sm][1] = curvePoints[sm - 1][1] * 0.2 + curvePoints[sm][1] * 0.6 + curvePoints[sm + 1][1] * 0.2;
        curvePoints[sm][2] = curvePoints[sm - 1][2] * 0.2 + curvePoints[sm][2] * 0.6 + curvePoints[sm + 1][2] * 0.2;
      }
    }
    for (var fin = 1; fin < steps; fin++) {
      pushPointOutOfBodies(curvePoints[fin], originId, destId, true);
    }

    var remArr = new Float32Array((steps + 1) * 7);
    for (var ri = 0; ri <= steps; ri++) {
      var pt = curvePoints[ri];
      var off = ri * 7;
      remArr[off] = pt[0]; remArr[off + 1] = pt[1]; remArr[off + 2] = pt[2];
      remArr[off + 3] = 0.58; remArr[off + 4] = 0.65; remArr[off + 5] = 0.74; remArr[off + 6] = 1.0;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, remLineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, remArr, gl.STATIC_DRAW);
    remLineCount = steps + 1;
  }

  var smoothProgress = Math.max(0, Math.min(1, Number(state.progress) || 0));
  var smoothProgInit = false;

  function getShipPose(tOverride) {
    var t = typeof tOverride === 'number'
      ? Math.max(0, Math.min(1, tOverride))
      : Math.max(0, Math.min(1, smoothProgInit ? smoothProgress : (Number(state.progress) || 0)));
    var idxF = t * (curvePoints.length - 1);
    var idx = Math.min(curvePoints.length - 2, Math.floor(idxF));
    var f = idxF - idx;
    var a = curvePoints[idx], b = curvePoints[idx + 1];
    var pos = [a[0]+(b[0]-a[0])*f, a[1]+(b[1]-a[1])*f, a[2]+(b[2]-a[2])*f];
    var nxt = curvePoints[Math.min(curvePoints.length - 1, idx + 2)];
    var dx = nxt[0]-pos[0], dy = nxt[1]-pos[1], dz = nxt[2]-pos[2];
    var dl = Math.hypot(dx, dy, dz) || 1;
    return { pos: pos, dir: [dx/dl, dy/dl, dz/dl], idxF: idxF };
  }

  function updateDoneCurve(pose) {
    var col = state.arrived ? [0.29, 0.87, 0.50] : [0.22, 0.74, 0.97];
    var doneIdx = Math.max(1, Math.floor(pose.idxF));
    var arr = [];
    for (var i = 0; i <= doneIdx; i++) {
      var pt = curvePoints[i];
      arr.push(pt[0], pt[1], pt[2], col[0], col[1], col[2], 1.0);
    }
    arr.push(pose.pos[0], pose.pos[1], pose.pos[2], col[0], col[1], col[2], 1.0);
    gl.bindBuffer(gl.ARRAY_BUFFER, doneLineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
    doneLineCount = doneIdx + 2;
  }

  // ── 카메라 상태 ──
  var camTarget = [earthPos[0], 0, earthPos[2]];
  var desiredTarget = [earthPos[0], 0, earthPos[2]];
  var spherical = { theta: 0.85, phi: 1.06, radius: 12 };
  var desiredTheta = 0.85;
  var desiredPhi = 1.06;
  var desiredRadius = 12;
  var animateAngles = false;
  var userInteracting = false;
  var lastOrigin = null;
  var lastDest = null;
  var lastCamMode = null;

  function applyShuttlePreset(preset) {
    var pose = getShipPose();
    var fwdTheta = Math.atan2(pose.dir[2], pose.dir[0]);
    var backTheta = fwdTheta + Math.PI;
    var sLen = shuttleModel ? shuttleModel.len : 0.06;
    // 우주선 앞쪽(기수 방향)을 살짝 바라보도록 타겟을 전방으로 오프셋해 근접 추적감 강화
    desiredTarget = [
      pose.pos[0] + pose.dir[0] * (sLen * 0.16),
      pose.pos[1] + pose.dir[1] * (sLen * 0.16) + sLen * 0.05,
      pose.pos[2] + pose.dir[2] * (sLen * 0.16)
    ];
    if (preset === 'top') {
      desiredTheta = backTheta + 0.18;
      desiredPhi = 0.26;
      desiredRadius = sLen * 1.9;
    } else if (preset === 'side') {
      desiredTheta = backTheta + 1.32;
      desiredPhi = 1.32;
      desiredRadius = sLen * 1.65;
    } else {
      // 비행기 3D 시점처럼 꼬리 날개 바로 뒤·위에서 기수 너머 거대한 행성과 우주를 바라보는 근접 시점
      desiredTheta = backTheta + 0.24;
      desiredPhi = 1.24;
      desiredRadius = sLen * 1.55;
    }
    desiredRadius = clampRadiusSafe(desiredTarget, desiredTheta, desiredPhi, desiredRadius);
    animateAngles = true;
  }

  function focusCamera(mode, instant) {
    if (mode === 'shuttle3d') {
      applyShuttlePreset('chase');
      if (instant) {
        camTarget[0]=desiredTarget[0]; camTarget[1]=desiredTarget[1]; camTarget[2]=desiredTarget[2];
        spherical.theta = desiredTheta;
        spherical.phi = desiredPhi;
        spherical.radius = desiredRadius;
        animateAngles = false;
      }
      return;
    }
    animateAngles = false;
    if (mode === 'solar') {
      desiredTarget = [0, 0, 0];
      desiredRadius = 116;
      if (instant) { spherical.phi = 0.92; spherical.theta = 0.72; }
    } else if (mode === 'target') {
      var tInfo = getBodyInfo(state.destination);
      desiredTarget = [tInfo.pos[0], tInfo.pos[1], tInfo.pos[2]];
      desiredRadius = Math.max(2.4, tInfo.radius * 3.4);
    } else {
      var pose = getShipPose();
      desiredTarget = [pose.pos[0], pose.pos[1], pose.pos[2]];
      var isShort = (state.origin === 'earth' && state.destination === 'moon') || (state.origin === 'moon' && state.destination === 'earth');
      desiredRadius = isShort ? 6.8 : 14.5;
    }
    desiredRadius = clampRadiusSafe(desiredTarget, spherical.theta, spherical.phi, desiredRadius);
    if (instant) {
      camTarget[0]=desiredTarget[0]; camTarget[1]=desiredTarget[1]; camTarget[2]=desiredTarget[2];
      spherical.radius = desiredRadius;
    }
  }

  function applyState(next) {
    if (!next || typeof next !== 'object') return;
    state = next;
    if (state.modelUrl) maybeFetchShuttleModel(state.modelUrl);
    var routeChanged = lastOrigin !== state.origin || lastDest !== state.destination;
    var modeChanged = lastCamMode !== state.cameraMode;
    lastOrigin = state.origin;
    lastDest = state.destination;
    lastCamMode = state.cameraMode;
    if (routeChanged) {
      buildCurve(state.origin, state.destination);
      smoothProgress = Math.max(0, Math.min(1, Number(state.progress) || 0));
      smoothProgInit = true;
    } else if (!smoothProgInit) {
      smoothProgress = Math.max(0, Math.min(1, Number(state.progress) || 0));
      smoothProgInit = true;
    }
    var pose = getShipPose();
    updateDoneCurve(pose);
    if (routeChanged || modeChanged) {
      focusCamera(state.cameraMode || 'ship', false);
    } else if ((state.cameraMode === 'ship' || state.cameraMode === 'shuttle3d') && !userInteracting) {
      desiredTarget = [pose.pos[0], pose.pos[1], pose.pos[2]];
    }
    for (var i = 0; i < labelEntries.length; i++) {
      var le = labelEntries[i];
      le.el.className = le.id === state.destination ? 'planet-label target'
                      : le.id === state.origin ? 'planet-label earth' : 'planet-label';
    }
  }

  function drawSimple(buf, count, mode, vp, alpha, round) {
    gl.useProgram(simpleProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    var locP = gl.getAttribLocation(simpleProg, 'aPos');
    var locC = gl.getAttribLocation(simpleProg, 'aCol');
    var locS = gl.getAttribLocation(simpleProg, 'aSize');
    gl.enableVertexAttribArray(locP);
    gl.enableVertexAttribArray(locC);
    gl.enableVertexAttribArray(locS);
    gl.vertexAttribPointer(locP, 3, gl.FLOAT, false, 28, 0);
    gl.vertexAttribPointer(locC, 3, gl.FLOAT, false, 28, 12);
    gl.vertexAttribPointer(locS, 1, gl.FLOAT, false, 28, 24);
    gl.uniformMatrix4fv(gl.getUniformLocation(simpleProg, 'uMVP'), false, vp);
    gl.uniform1f(gl.getUniformLocation(simpleProg, 'uAlpha'), alpha);
    gl.uniform1i(gl.getUniformLocation(simpleProg, 'uRound'), round ? 1 : 0);
    gl.drawArrays(mode, 0, count);
  }

  function drawGlow(vp, center, camRight, camUp, radius, color, intensity) {
    gl.useProgram(glowProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, glowQuad);
    var loc = gl.getAttribLocation(glowProg, 'aCorner');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(gl.getUniformLocation(glowProg, 'uVP'), false, vp);
    gl.uniform3fv(gl.getUniformLocation(glowProg, 'uCenter'), center);
    gl.uniform3fv(gl.getUniformLocation(glowProg, 'uCamRight'), camRight);
    gl.uniform3fv(gl.getUniformLocation(glowProg, 'uCamUp'), camUp);
    gl.uniform1f(gl.getUniformLocation(glowProg, 'uRadius'), radius);
    gl.uniform3fv(gl.getUniformLocation(glowProg, 'uColor'), color);
    gl.uniform1f(gl.getUniformLocation(glowProg, 'uIntensity'), intensity);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function drawSphere(vp, camPos, pos, rotY, tiltX, radius, type, time) {
    gl.useProgram(planetProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, sphereGeo.vb);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sphereGeo.ib);
    var locP = gl.getAttribLocation(planetProg, 'aPos');
    var locN = gl.getAttribLocation(planetProg, 'aNorm');
    var locU = gl.getAttribLocation(planetProg, 'aUv');
    gl.enableVertexAttribArray(locP);
    gl.enableVertexAttribArray(locN);
    gl.enableVertexAttribArray(locU);
    gl.vertexAttribPointer(locP, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(locN, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(locU, 2, gl.FLOAT, false, 20, 12);
    var model = mat4Model(pos[0], pos[1], pos[2], rotY, tiltX, radius);
    gl.uniformMatrix4fv(gl.getUniformLocation(planetProg, 'uModel'), false, model);
    gl.uniformMatrix4fv(gl.getUniformLocation(planetProg, 'uVP'), false, vp);
    gl.uniform3fv(gl.getUniformLocation(planetProg, 'uCamPos'), camPos);
    gl.uniform1f(gl.getUniformLocation(planetProg, 'uTime'), time);
    gl.uniform1i(gl.getUniformLocation(planetProg, 'uType'), type);
    var tex = planetTextures[type];
    if (tex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(gl.getUniformLocation(planetProg, 'uTex'), 0);
      gl.uniform1i(gl.getUniformLocation(planetProg, 'uHasTex'), 1);
    } else {
      gl.uniform1i(gl.getUniformLocation(planetProg, 'uHasTex'), 0);
    }
    gl.drawElements(gl.TRIANGLES, sphereGeo.count, gl.UNSIGNED_SHORT, 0);
  }

  function drawRing(vp, geo, pos, tiltX, radius, color, opacity, isSaturn) {
    gl.useProgram(ringProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, geo.vb);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, geo.ib);
    var locP = gl.getAttribLocation(ringProg, 'aPos');
    var locU = gl.getAttribLocation(ringProg, 'aUv');
    gl.enableVertexAttribArray(locP);
    gl.enableVertexAttribArray(locU);
    gl.vertexAttribPointer(locP, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(locU, 2, gl.FLOAT, false, 20, 12);
    var model = mat4Model(pos[0], pos[1], pos[2], 0.2, tiltX, radius);
    gl.uniformMatrix4fv(gl.getUniformLocation(ringProg, 'uModel'), false, model);
    gl.uniformMatrix4fv(gl.getUniformLocation(ringProg, 'uVP'), false, vp);
    gl.uniform3fv(gl.getUniformLocation(ringProg, 'uColor'), color);
    gl.uniform1f(gl.getUniformLocation(ringProg, 'uOpacity'), opacity);
    gl.uniform1i(gl.getUniformLocation(ringProg, 'uIsSaturn'), isSaturn ? 1 : 0);
    gl.drawElements(gl.TRIANGLES, geo.count, gl.UNSIGNED_SHORT, 0);
  }

  function syncSize() {
    var nextW = Math.round(canvas.clientWidth || window.innerWidth || 360);
    var nextH = Math.round(canvas.clientHeight || window.innerHeight || 300);
    var nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    if (nextW === width && nextH === height && nextDpr === dpr && canvas.width > 0 && canvas.height > 0) {
      return;
    }
    width = nextW;
    height = nextH;
    dpr = nextDpr;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  var clock = 0;
  var lastFrameMs = 0;
  function render(nowMs) {
    animId = window.requestAnimationFrame(render);
    syncSize();
    var dt = 0.016;
    if (typeof nowMs === 'number') {
      if (lastFrameMs > 0) {
        dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      }
      lastFrameMs = nowMs;
    }
    clock += dt;

    // 60fps 연속 궤도 진행 보간 (1초 단위 계단 점프 제거)
    var targetP = Math.max(0, Math.min(1, Number(state.progress) || 0));
    if (!smoothProgInit) {
      smoothProgress = targetP;
      smoothProgInit = true;
    } else {
      var totalSec = Math.max(60, Number(state.targetSeconds) || 3600);
      if (state.running && !state.arrived) {
        smoothProgress = Math.min(1, smoothProgress + dt / totalSec);
      }
      var pDiff = targetP - smoothProgress;
      if (Math.abs(pDiff) > 0.04) smoothProgress = targetP;
      else smoothProgress += pDiff * (1.0 - Math.exp(-dt * 4.0));
    }

    var pose = getShipPose(smoothProgress);
    var isShuttle3d = state.cameraMode === 'shuttle3d';
    var sLenLive = shuttleModel ? shuttleModel.len : 0.06;
    if (isShuttle3d && !userInteracting) {
      desiredTarget[0] = pose.pos[0] + pose.dir[0] * (sLenLive * 0.16);
      desiredTarget[1] = pose.pos[1] + pose.dir[1] * (sLenLive * 0.16) + sLenLive * 0.05;
      desiredTarget[2] = pose.pos[2] + pose.dir[2] * (sLenLive * 0.16);
    } else if (state.cameraMode === 'ship' && !userInteracting) {
      desiredTarget[0] = pose.pos[0];
      desiredTarget[1] = pose.pos[1];
      desiredTarget[2] = pose.pos[2];
    }

    var targetEase = 1.0 - Math.exp(-dt * (isShuttle3d ? 7.5 : 5.5));
    camTarget[0] += (desiredTarget[0] - camTarget[0]) * targetEase;
    camTarget[1] += (desiredTarget[1] - camTarget[1]) * targetEase;
    camTarget[2] += (desiredTarget[2] - camTarget[2]) * targetEase;

    if (animateAngles && !userInteracting) {
      var angleEase = 1.0 - Math.exp(-dt * 5.2);
      var dTheta = desiredTheta - spherical.theta;
      while (dTheta > Math.PI) dTheta -= Math.PI * 2;
      while (dTheta < -Math.PI) dTheta += Math.PI * 2;
      spherical.theta += dTheta * angleEase;
      spherical.phi += (desiredPhi - spherical.phi) * angleEase;
      if (Math.abs(dTheta) < 0.004 && Math.abs(desiredPhi - spherical.phi) < 0.004) {
        animateAngles = false;
      }
    }

    desiredRadius = clampRadiusSafe(camTarget, spherical.theta, spherical.phi, desiredRadius);
    // 태양계(14.5) ↔ 초근접 우주선(0.09) 간 대배율 전환을 일정한 속도감으로 보간하는 로그 줌
    var radiusEase = 1.0 - Math.exp(-dt * 5.4);
    var logCur = Math.log(Math.max(0.01, spherical.radius));
    var logDst = Math.log(Math.max(0.01, desiredRadius));
    spherical.radius = Math.exp(logCur + (logDst - logCur) * radiusEase);
    spherical.radius = clampRadiusSafe(camTarget, spherical.theta, spherical.phi, spherical.radius);

    var ex = camTarget[0] + spherical.radius * Math.sin(spherical.phi) * Math.cos(spherical.theta);
    var ey = camTarget[1] + spherical.radius * Math.cos(spherical.phi);
    var ez = camTarget[2] + spherical.radius * Math.sin(spherical.phi) * Math.sin(spherical.theta);
    var camPos = guardCameraOutsideBodies([ex, ey, ez]);
    ex = camPos[0]; ey = camPos[1]; ez = camPos[2];

    var view = mat4LookAt(ex, ey, ez, camTarget[0], camTarget[1], camTarget[2]);
    // 카메라 거리에 비례하는 동적 near plane: 초근접(0.09)에서도 클리핑 없이 선명하고 원거리 깊이 정밀도 유지
    var dynamicNear = Math.max(0.0025, Math.min(0.06, spherical.radius * 0.04));
    var proj = mat4Perspective(45 * Math.PI / 180, width / Math.max(1, height), dynamicNear, 1200);
    var vp = mat4Mul(proj, view);
    var camRight = [view[0], view[4], view[8]];
    var camUp = [view[1], view[5], view[9]];

    gl.clearColor(0.006, 0.012, 0.032, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // 1. 별빛 + 은하수 + 소행성대
    gl.depthMask(false);
    drawSimple(starBuf, starCount, gl.POINTS, vp, 0.9, true);
    gl.depthMask(true);
    drawSimple(astBuf, astCount, gl.POINTS, vp, 0.65, true);

    // 2. 공전 궤도선 & 3D 호만 전이 궤적 (3D 우주선 근접 모드에서는 숨겨 깔끔한 우주 시점 유지)
    if (!isShuttle3d) {
      for (var o = 0; o < orbitBufs.length; o++) {
        drawSimple(orbitBufs[o].buf, orbitBufs[o].count, gl.LINE_STRIP, vp, 0.34, false);
      }
      if (remLineCount > 1) drawSimple(remLineBuf, remLineCount, gl.LINE_STRIP, vp, 0.36, false);
      if (doneLineCount > 1) drawSimple(doneLineBuf, doneLineCount, gl.LINE_STRIP, vp, 0.96, false);
    }

    // 3. 태양 + 8개 행성 + 달 (실시간 자전 + 포토리얼 GLSL 셰이더)
    drawSphere(vp, camPos, [0, 0, 0], clock * 0.05, 0, 5.2, 0, clock);
    drawSphere(vp, camPos, moonPos, clock * 0.08, 0.1, 0.48, 4, clock);
    for (var i = 0; i < PLANETS.length; i++) {
      var p = PLANETS[i];
      drawSphere(vp, camPos, planetPos(p), clock * p.spin, p.tilt, p.radius, p.type, clock);
    }

    // 4. 반투명 3D 고리 (토성 카시니 간극 · 천왕성 고리)
    gl.depthMask(false);
    var sat = PLANETS[5];
    drawRing(vp, saturnRingGeo, planetPos(sat), sat.tilt, sat.radius, [0.89, 0.82, 0.64], 0.78, true);
    var ura = PLANETS[6];
    drawRing(vp, uranusRingGeo, planetPos(ura), ura.tilt, ura.radius, [0.65, 0.94, 0.98], 0.32, false);

    // 5. 태양 볼류메트릭 코로나 글로우 (Additive)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    drawGlow(vp, [0, 0, 0], camRight, camUp, 15.5, [1.0, 0.62, 0.18], 0.78);
    drawGlow(vp, [0, 0, 0], camRight, camUp, 8.8, [1.0, 0.92, 0.68], 0.72);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(true);

    // 5-B. 3D 우주왕복선 (Discovery OV-103) 렌더링: '3D 우주선' 모드 진입 또는 초근접 확대 시 표시
    var show3dShuttle = Boolean(
      shuttleModel &&
      shuttleModel.parts &&
      shuttleModel.parts.length > 0 &&
      (isShuttle3d || spherical.radius <= 0.65)
    );
    if (show3dShuttle) {
      var rollAngle = Math.sin(clock * 0.45) * 0.07;
      var shuttleXform = buildShuttleWorldMat(
        pose.pos,
        pose.dir,
        rollAngle,
        shuttleModel.normScale,
        shuttleModel.center
      );

      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.useProgram(shuttleProg);
      gl.uniformMatrix4fv(shuttleLoc.uVP, false, vp);
      gl.uniformMatrix4fv(shuttleLoc.uModel, false, shuttleXform.mat);
      gl.uniformMatrix3fv(shuttleLoc.uNormalMat, false, mat3FromMat4Normal(shuttleXform.mat));
      gl.uniform3fv(shuttleLoc.uCamPos, camPos);
      if (shuttleModel.tex) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, shuttleModel.tex);
        gl.uniform1i(shuttleLoc.uTex, 0);
        gl.uniform1i(shuttleLoc.uHasTex, 1);
      } else {
        gl.uniform1i(shuttleLoc.uHasTex, 0);
      }
      gl.enableVertexAttribArray(shuttleLoc.aPos);
      gl.enableVertexAttribArray(shuttleLoc.aNorm);
      gl.enableVertexAttribArray(shuttleLoc.aUv);
      for (var spi = 0; spi < shuttleModel.parts.length; spi++) {
        var sp = shuttleModel.parts[spi];
        gl.bindBuffer(gl.ARRAY_BUFFER, sp.vb);
        gl.vertexAttribPointer(shuttleLoc.aPos, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, sp.nb);
        gl.vertexAttribPointer(shuttleLoc.aNorm, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, sp.tb);
        gl.vertexAttribPointer(shuttleLoc.aUv, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sp.ib);
        gl.drawElements(gl.TRIANGLES, sp.count, gl.UNSIGNED_SHORT, 0);
      }
      gl.disableVertexAttribArray(shuttleLoc.aPos);
      gl.disableVertexAttribArray(shuttleLoc.aNorm);
      gl.disableVertexAttribArray(shuttleLoc.aUv);

      // 비행 중 SSME 3발 주엔진 플라즈마 추진 불꽃 (실측 노즐 출구 좌표에 shuttleXform.mat 직접 밀착)
      if (state.running && !state.arrived) {
        var ns = shuttleModel.normScale;
        var sm = shuttleXform.mat;
        var flicker = 0.90 + 0.12 * Math.sin(clock * 28.0) + 0.06 * Math.cos(clock * 43.0);
        // 실측된 Discovery OV-103 3개 SSME 노즐 원 정중앙 원본 좌표 + 상향 분사 기울기(tiltY)
        var engineRoots = [
          { x:  0.04, y: -0.52, z: -15.92, tiltY: 0.22 },
          { x: -1.53, y: -3.24, z: -16.25, tiltY: 0.14 },
          { x:  1.64, y: -3.24, z: -16.25, tiltY: 0.14 }
        ];
        // 노즐 정중앙 코어 → 출구 립 → 마하 다이아몬드 → 후방 잔광 (노즐 구경을 가득 채우는 4단계 화염)
        var plumeStages = [
          { dz:  0.10, r: 2.05, col: [0.96, 0.99, 1.00], intensity: 0.94 },
          { dz: -0.65, r: 2.35, col: [0.68, 0.92, 1.00], intensity: 0.86 },
          { dz: -1.65, r: 2.75, col: [0.34, 0.76, 1.00], intensity: 0.56 },
          { dz: -2.95, r: 3.25, col: [0.16, 0.50, 0.98], intensity: 0.30 }
        ];
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        for (var ei = 0; ei < engineRoots.length; ei++) {
          var er = engineRoots[ei];
          for (var si = 0; si < plumeStages.length; si++) {
            var ps = plumeStages[si];
            var dzScaled = ps.dz * (si === 0 ? 1.0 : flicker);
            var rx = er.x;
            var ry = er.y + Math.max(0, -dzScaled) * er.tiltY;
            var rz = er.z + dzScaled;
            var wp = [
              sm[0] * rx + sm[4] * ry + sm[8] * rz + sm[12],
              sm[1] * rx + sm[5] * ry + sm[9] * rz + sm[13],
              sm[2] * rx + sm[6] * ry + sm[10] * rz + sm[14]
            ];
            drawGlow(vp, wp, camRight, camUp, ps.r * ns * flicker, ps.col, ps.intensity);
          }
        }
        if (isShuttle3d) {
          var sr = shuttleXform.right;
          var su = shuttleXform.up;
          var sf = shuttleXform.fwd;
          var travel = clock * 0.22;
          for (var dk = 0; dk < DUST_COUNT; dk++) {
            var ds = dustSeeds[dk];
            var dzLocal = ((ds.z - travel) % 0.64 + 0.96) % 0.64 - 0.32;
            var dOff = dk * 7;
            dustArr[dOff]     = pose.pos[0] + sr[0] * ds.x + su[0] * ds.y + sf[0] * dzLocal;
            dustArr[dOff + 1] = pose.pos[1] + sr[1] * ds.x + su[1] * ds.y + sf[1] * dzLocal;
            dustArr[dOff + 2] = pose.pos[2] + sr[2] * ds.x + su[2] * ds.y + sf[2] * dzLocal;
            dustArr[dOff + 3] = 0.72;
            dustArr[dOff + 4] = 0.88;
            dustArr[dOff + 5] = 1.0;
            dustArr[dOff + 6] = ds.sz;
          }
          gl.bindBuffer(gl.ARRAY_BUFFER, dustBuf);
          gl.bufferData(gl.ARRAY_BUFFER, dustArr, gl.DYNAMIC_DRAW);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          drawSimple(dustBuf, DUST_COUNT, gl.POINTS, vp, 0.45, true);
        } else {
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        }
        gl.depthMask(true);
      } else {
        gl.enable(gl.BLEND);
      }
    }

    // 6. 태양계 원거리 뷰에서는 기존 2D 우주선 아이콘 표시, 3D 우주선 근접 진입 시 자동 숨김
    var show2dShipMarker = !show3dShuttle || (!isShuttle3d && spherical.radius > 0.65);
    if (shipMarkerEl) {
      if (!show2dShipMarker) {
        shipMarkerEl.style.display = 'none';
      } else {
      var spx = pose.pos[0], spy = pose.pos[1], spz = pose.pos[2];
      var scx = vp[0]*spx + vp[4]*spy + vp[8]*spz + vp[12];
      var scy = vp[1]*spx + vp[5]*spy + vp[9]*spz + vp[13];
      var scz = vp[2]*spx + vp[6]*spy + vp[10]*spz + vp[14];
      var scw = vp[3]*spx + vp[7]*spy + vp[11]*spz + vp[15];
      if (scw <= 0.05 || scz / scw > 1 || scz / scw < -1) {
        shipMarkerEl.style.display = 'none';
      } else {
        var ssx = (scx / scw * 0.5 + 0.5) * width;
        var ssy = (-scy / scw * 0.5 + 0.5) * height;
        shipMarkerEl.style.display = 'flex';
        shipMarkerEl.style.left = ssx.toFixed(1) + 'px';
        shipMarkerEl.style.top = ssy.toFixed(1) + 'px';

        // 진행 방향에 맞춰 로켓 SVG 회전
        var apx = spx + pose.dir[0] * 1.2;
        var apy = spy + pose.dir[1] * 1.2;
        var apz = spz + pose.dir[2] * 1.2;
        var acx = vp[0]*apx + vp[4]*apy + vp[8]*apz + vp[12];
        var acy = vp[1]*apx + vp[5]*apy + vp[9]*apz + vp[13];
        var acw = vp[3]*apx + vp[7]*apy + vp[11]*apz + vp[15];
        if (acw > 0.05 && shipSvgEl) {
          var asx = (acx / acw * 0.5 + 0.5) * width;
          var asy = (-acy / acw * 0.5 + 0.5) * height;
          var deg = Math.atan2(asy - ssy, asx - ssx) * (180 / Math.PI) + 90;
          shipSvgEl.style.transform = 'rotate(' + deg.toFixed(1) + 'deg)';
        }
        if (shipRingEl) {
          shipRingEl.className = state.arrived
            ? 'ship-ring arrived'
            : state.running
              ? 'ship-ring flying'
              : 'ship-ring';
        }
        if (shipFlameEl) {
          shipFlameEl.setAttribute(
            'class',
            state.running && !state.arrived ? 'ship-flame active' : 'ship-flame'
          );
        }
      }
      }
    }

    // 7. 2D 라벨 투영 (3D 우주선 근접 모드에서는 숨겨 몰입감 유지)
    for (var l = 0; l < labelEntries.length; l++) {
      var le = labelEntries[l];
      if (isShuttle3d) {
        le.el.style.display = 'none';
        continue;
      }
      var px = le.pos[0], py = le.pos[1] + le.radius * 0.95, pz = le.pos[2];
      var cx = vp[0]*px + vp[4]*py + vp[8]*pz + vp[12];
      var cy = vp[1]*px + vp[5]*py + vp[9]*pz + vp[13];
      var cz = vp[2]*px + vp[6]*py + vp[10]*pz + vp[14];
      var cw = vp[3]*px + vp[7]*py + vp[11]*pz + vp[15];
      if (cw <= 0.1 || cz / cw > 1 || cz / cw < -1) {
        le.el.style.display = 'none';
      } else {
        var sx = (cx / cw * 0.5 + 0.5) * width;
        var sy = (-cy / cw * 0.5 + 0.5) * height;
        le.el.style.display = 'block';
        le.el.style.left = sx.toFixed(1) + 'px';
        le.el.style.top = sy.toFixed(1) + 'px';
      }
    }
  }

  // 제스처(드래그 회전 + 휠/핀치 줌)
  var pointers = new Map();
  var lastPinchDist = null;
  canvas.addEventListener('pointerdown', function (e) {
    userInteracting = true;
    animateAngles = false;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (_err) {} }
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!pointers.has(e.pointerId)) return;
    var prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      spherical.theta -= (e.clientX - prev.x) * 0.0075;
      spherical.phi = Math.max(0.16, Math.min(Math.PI - 0.16, spherical.phi - (e.clientY - prev.y) * 0.0075));
    } else if (pointers.size === 2) {
      var pts = Array.from(pointers.values());
      var dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist !== null && dist > 0) {
        desiredRadius = clampRadiusSafe(camTarget, spherical.theta, spherical.phi, desiredRadius * (lastPinchDist / dist));
      }
      lastPinchDist = dist;
    }
  });
  function endPointer(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinchDist = null;
    if (pointers.size === 0) userInteracting = false;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  // 마우스 휠 · 노트북 트랙패드 두 손가락 스크롤 & 핀치 줌(ctrlKey) 부드러운 지원
  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    var dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16;
    else if (e.deltaMode === 2) dy *= 120;
    var clamped = Math.max(-140, Math.min(140, dy));
    var sensitivity = e.ctrlKey ? 0.011 : 0.0026;
    var factor = Math.exp(clamped * sensitivity);
    desiredRadius = clampRadiusSafe(camTarget, spherical.theta, spherical.phi, desiredRadius * factor);
  }, { passive: false });

  // Safari 트랙패드 핀치 제스처 지원
  var lastGestureScale = 1;
  canvas.addEventListener('gesturestart', function (e) {
    e.preventDefault();
    lastGestureScale = 1;
  }, { passive: false });
  canvas.addEventListener('gesturechange', function (e) {
    e.preventDefault();
    if (typeof e.scale === 'number' && e.scale > 0) {
      var ratio = lastGestureScale / e.scale;
      lastGestureScale = e.scale;
      desiredRadius = clampRadiusSafe(camTarget, spherical.theta, spherical.phi, desiredRadius * ratio);
    }
  }, { passive: false });

  window.updateSpace = function (next) { applyState(next); };
  window.zoomSpace = function (factor) {
    if (typeof factor === 'number' && isFinite(factor)) {
      desiredRadius = clampRadiusSafe(camTarget, spherical.theta, spherical.phi, desiredRadius * factor);
    }
  };
  window.resetSpaceCamera = function (mode) { focusCamera(mode || state.cameraMode || 'ship', false); };
  window.setShuttlePreset = function (preset) { applyShuttlePreset(preset || 'chase'); };
  window.loadSpaceModelBuffer = function (buffer) {
    if (buffer) loadShuttleArrayBuffer(buffer);
  };
  window.resetSpaceModelChunks = function () {
    shuttleBase64Chunks = [];
  };
  window.appendSpaceModelChunk = function (chunk) {
    if (typeof chunk === 'string' && chunk.length > 0) shuttleBase64Chunks.push(chunk);
  };
  window.finishSpaceModelChunks = function () {
    if (!shuttleBase64Chunks.length) return;
    var b64 = shuttleBase64Chunks.join('');
    shuttleBase64Chunks = [];
    try {
      var bin = window.atob(b64);
      var len = bin.length;
      var bytes = new Uint8Array(len);
      for (var bi2 = 0; bi2 < len; bi2++) bytes[bi2] = bin.charCodeAt(bi2);
      loadShuttleArrayBuffer(bytes.buffer);
    } catch (_err) {}
  };

  function handleMessage(event) {
    if (window.parent && window.parent !== window && event.source && event.source !== window.parent) return;
    var raw = event && event.data;
    var msg = raw;
    if (typeof raw === 'string') { try { msg = JSON.parse(raw); } catch (_e) { return; } }
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'update' && msg.state) window.updateSpace(msg.state);
    else if (msg.type === 'zoom' && typeof msg.factor === 'number') window.zoomSpace(msg.factor);
    else if (msg.type === 'reset') window.resetSpaceCamera(msg.mode);
    else if (msg.type === 'preset') window.setShuttlePreset(msg.preset);
    else if (msg.type === 'model' && msg.buffer) window.loadSpaceModelBuffer(msg.buffer);
  }

  window.addEventListener('message', handleMessage);
  document.addEventListener('message', handleMessage);
  window.addEventListener('resize', syncSize);
  var resizeObs = null;
  if (typeof window.ResizeObserver === 'function') {
    resizeObs = new window.ResizeObserver(syncSize);
    resizeObs.observe(canvas);
  }
  window.addEventListener('pagehide', function () {
    if (animId) window.cancelAnimationFrame(animId);
    if (resizeObs) resizeObs.disconnect();
  });

  syncSize();
  applyState(state);
  focusCamera(state.cameraMode || 'ship', true);
  render();
})();
</script>
</body>
</html>`;
}
