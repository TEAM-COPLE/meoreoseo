/**
 * 순수 WebGL + GLSL 기반 Boeing 777-300ER 순항 3D 비행기 자유 시점 엔진.
 * - 외부 Three.js CDN 의존 0: 내장 glTF 2.0 바이너리(.glb) 파서로 실제 Boeing 777-300ER 모델 렌더링
 * - 로딩 중 / 오프라인 시 경량 프로시저럴 3D 기체로 끊김 없이 즉시 폴백
 * - 이륙 후 순항 안정화 진입 시 자연스러운 기체 수평 안정화 + 카메라 스윕 애니메이션
 * - 아래: 실시간 ArcGIS 3D 위성/다크 지도 7×7 타일 + 비행기 그림자
 * - 위: 360° 대기 산란 하늘 돔 + 태양/달 + 입체 구름층 + 쌍발 GE90 엔진 비행운
 * - 360° 자유 스와이프 시점(상하: 지평선 하늘 ↔ 수직 탑다운, 좌우: 360°) + 핀치/휠 줌
 */
export function buildFlightPlane3dEngineScript(): string {
  return `
  function createPlane3DEngine(canvas) {
    var gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false
    }) || canvas.getContext('experimental-webgl', {
      alpha: false,
      antialias: true
    });

    if (!gl) {
      return null;
    }

    var DEG = Math.PI / 180;
    var active = false;
    var destroyed = false;
    var rafId = 0;
    var lastFrameTime = 0;
    var simTime = 0;

    // 진입 안정화 애니메이션 (0 -> 1, 2.2초 동안 기체 수평 안정화 + 카메라 스윕)
    var enterElapsed = 0;
    var userInteracted = false;

    // 카메라 상태 (yaw: 좌우 360°, pitch: 0.10=낮은 하늘/수평선 ~ 1.545=수직 탑다운)
    var MIN_CAM_DIST = 4.6;
    var MAX_CAM_DIST = 11.2;
    var camYaw = 0.78;
    var camPitch = 0.34;
    var camDist = 9.2;
    var targetYaw = 0.34;
    var targetPitch = 0.66;
    var targetDist = 6.8;
    var resetToggleTopDown = false;

    // 비행 상태 (순항 안정화 이후만 3D 비행기 뷰 표시)
    var st = {
      fromLat: 37.5585,
      fromLng: 126.7906,
      toLat: 33.5113,
      toLng: 126.4930,
      progress: 0.35,
      flightSeconds: 3600,
      running: true,
      arrived: false,
      mapStyle: 'satellite',
      routeId: 'cju',
      modelUrl: ''
    };
    // 1초 단위 계단식 progress 점프를 없애기 위한 60fps 연속 보간 상태
    var smoothProgress = 0.35;
    var smoothInitialized = false;
    var visualDriftTiles = 0;
    var lastRouteId = '';

    // 실제 GLB 모델 상태
    var glbModel = null; // { parts: [{ vb, nb, ib, count, idxType, localMat, baseColor, metallic, roughness }], normMat }
    var glbFetchStarted = false;

    // ─── 행렬 유틸리티 (Column-major WebGL) ───────────────────────
    function mat4Create() {
      var out = new Float32Array(16);
      out[0] = 1; out[5] = 1; out[10] = 1; out[15] = 1;
      return out;
    }

    function mat4Perspective(fovy, aspect, near, far) {
      var f = 1.0 / Math.tan(fovy * 0.5);
      var nf = 1.0 / (near - far);
      var out = new Float32Array(16);
      out[0] = f / aspect;
      out[5] = f;
      out[10] = (far + near) * nf;
      out[11] = -1;
      out[14] = 2 * far * near * nf;
      return out;
    }

    function mat4LookAt(eye, target, up) {
      var zx = eye[0] - target[0];
      var zy = eye[1] - target[1];
      var zz = eye[2] - target[2];
      var zLen = Math.hypot(zx, zy, zz) || 1;
      zx /= zLen; zy /= zLen; zz /= zLen;

      var xx = up[1] * zz - up[2] * zy;
      var xy = up[2] * zx - up[0] * zz;
      var xz = up[0] * zy - up[1] * zx;
      var xLen = Math.hypot(xx, xy, xz) || 1;
      xx /= xLen; xy /= xLen; xz /= xLen;

      var yx = zy * xz - zz * xy;
      var yy = zz * xx - zx * xz;
      var yz = zx * xy - zy * xx;

      var out = new Float32Array(16);
      out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
      out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
      out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
      out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
      out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
      out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
      out[15] = 1;
      return out;
    }

    function mat4Multiply(a, b) {
      var out = new Float32Array(16);
      for (var col = 0; col < 4; col++) {
        var b0 = b[col * 4];
        var b1 = b[col * 4 + 1];
        var b2 = b[col * 4 + 2];
        var b3 = b[col * 4 + 3];
        out[col * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
        out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
        out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
        out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
      }
      return out;
    }

    function mat4Translate(tx, ty, tz) {
      var out = mat4Create();
      out[12] = tx; out[13] = ty; out[14] = tz;
      return out;
    }

    function mat4Scale(sx, sy, sz) {
      var out = new Float32Array(16);
      out[0] = sx; out[5] = sy; out[10] = sz; out[15] = 1;
      return out;
    }

    function mat4RotateX(rad) {
      var c = Math.cos(rad), s = Math.sin(rad);
      var out = mat4Create();
      out[5] = c; out[6] = s; out[9] = -s; out[10] = c;
      return out;
    }

    function mat4RotateY(rad) {
      var c = Math.cos(rad), s = Math.sin(rad);
      var out = mat4Create();
      out[0] = c; out[2] = -s; out[8] = s; out[10] = c;
      return out;
    }

    function mat4RotateZ(rad) {
      var c = Math.cos(rad), s = Math.sin(rad);
      var out = mat4Create();
      out[0] = c; out[1] = s; out[4] = -s; out[5] = c;
      return out;
    }

    function mat4FromNode(node) {
      if (node.matrix && node.matrix.length === 16) {
        return new Float32Array(node.matrix);
      }
      var t = node.translation || [0, 0, 0];
      var r = node.rotation || [0, 0, 0, 1];
      var s = node.scale || [1, 1, 1];
      var x = r[0], y = r[1], z = r[2], w = r[3];
      var x2 = x + x, y2 = y + y, z2 = z + z;
      var xx = x * x2, xy = x * y2, xz = x * z2;
      var yy = y * y2, yz = y * z2, zz = z * z2;
      var wx = w * x2, wy = w * y2, wz = w * z2;
      var out = new Float32Array(16);
      out[0] = (1 - (yy + zz)) * s[0];
      out[1] = (xy + wz) * s[0];
      out[2] = (xz - wy) * s[0];
      out[3] = 0;
      out[4] = (xy - wz) * s[1];
      out[5] = (1 - (xx + zz)) * s[1];
      out[6] = (yz + wx) * s[1];
      out[7] = 0;
      out[8] = (xz + wy) * s[2];
      out[9] = (yz - wx) * s[2];
      out[10] = (1 - (xx + yy)) * s[2];
      out[11] = 0;
      out[12] = t[0];
      out[13] = t[1];
      out[14] = t[2];
      out[15] = 1;
      return out;
    }

    function mat3InverseTranspose(m) {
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
      out[0] = x0 * inv;
      out[1] = y0 * inv;
      out[2] = z0 * inv;
      out[3] = (c2y * c0z - c2z * c0y) * inv;
      out[4] = (c2z * c0x - c2x * c0z) * inv;
      out[5] = (c2x * c0y - c2y * c0x) * inv;
      out[6] = (c0y * c1z - c0z * c1y) * inv;
      out[7] = (c0z * c1x - c0x * c1z) * inv;
      out[8] = (c0x * c1y - c0y * c1x) * inv;
      return out;
    }

    function xformPoint(m, p) {
      return [
        m[0] * p[0] + m[4] * p[1] + m[8]  * p[2] + m[12],
        m[1] * p[0] + m[5] * p[1] + m[9]  * p[2] + m[13],
        m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]
      ];
    }

    // ─── 셰이더 컴파일 헬퍼 ────────────────────────────────────────
    function compileShader(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        if (window.console && console.error) {
          console.error('[plane3d shader error]', gl.getShaderInfoLog(sh));
        }
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }

    function createProgram(vsSrc, fsSrc) {
      var vs = compileShader(gl.VERTEX_SHADER, vsSrc);
      var fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
      if (!vs || !fs) return null;
      var prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.deleteProgram(prog);
        return null;
      }
      return prog;
    }

    // ─── 1) 360° 대기 산란 하늘 돔 셰이더 ──────────────────────────
    var skyProg = createProgram(
      'attribute vec3 aPos;' +
      'uniform mat4 uViewProj;' +
      'varying vec3 vDir;' +
      'void main(){' +
      '  vDir = aPos;' +
      '  gl_Position = uViewProj * vec4(aPos, 1.0);' +
      '}',
      'precision highp float;' +
      'varying vec3 vDir;' +
      'uniform vec3 uSunDir;' +
      'uniform float uNight;' +
      'uniform float uTime;' +
      'float hash31(vec3 p){' +
      '  p = fract(p * 0.3183099 + 0.1);' +
      '  p *= 17.0;' +
      '  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));' +
      '}' +
      'void main(){' +
      '  vec3 d = normalize(vDir);' +
      '  float up = clamp(d.y, 0.0001, 1.0);' +
      '  vec3 dayZenith = vec3(0.08, 0.28, 0.62);' +
      '  vec3 dayMid = vec3(0.24, 0.56, 0.89);' +
      '  vec3 dayHorizon = vec3(0.76, 0.89, 0.98);' +
      '  vec3 dayBelow = vec3(0.46, 0.66, 0.84);' +
      '  vec3 daySky = mix(dayHorizon, dayMid, pow(up, 0.45));' +
      '  daySky = mix(daySky, dayZenith, pow(up, 1.25));' +
      '  if (d.y < 0.0) daySky = mix(dayHorizon, dayBelow, smoothstep(0.08, 0.55, -d.y));' +
      '  vec3 nightZenith = vec3(0.02, 0.04, 0.10);' +
      '  vec3 nightMid = vec3(0.05, 0.10, 0.22);' +
      '  vec3 nightHorizon = vec3(0.12, 0.21, 0.36);' +
      '  vec3 nightBelow = vec3(0.06, 0.12, 0.22);' +
      '  vec3 nightSky = mix(nightHorizon, nightMid, pow(up, 0.5));' +
      '  nightSky = mix(nightSky, nightZenith, pow(up, 1.3));' +
      '  if (d.y < 0.0) nightSky = mix(nightHorizon, nightBelow, smoothstep(0.08, 0.55, -d.y));' +
      '  vec3 col = mix(daySky, nightSky, uNight);' +
      '  float sunDot = max(dot(d, normalize(uSunDir)), 0.0001);' +
      '  float sunHalo = pow(sunDot, 10.0) * mix(0.45, 0.18, uNight);' +
      '  float sunGlow = pow(sunDot, 96.0) * mix(0.9, 0.45, uNight);' +
      '  float sunDisc = smoothstep(0.9985, 0.9994, sunDot);' +
      '  vec3 sunTint = mix(vec3(1.0, 0.95, 0.82), vec3(0.78, 0.88, 1.0), uNight);' +
      '  col += sunTint * (sunHalo * 0.55 + sunGlow * 0.8 + sunDisc * 1.4);' +
      '  float horizonBand = exp(-abs(d.y) * 14.0) * mix(0.24, 0.09, uNight);' +
      '  col += mix(vec3(0.85, 0.93, 1.0), vec3(0.22, 0.36, 0.58), uNight) * horizonBand;' +
      '  if (uNight > 0.05 && d.y > 0.05) {' +
      '    vec3 cell = floor(d * 180.0);' +
      '    float s = hash31(cell);' +
      '    if (s > 0.9935) {' +
      '      float tw = 0.65 + 0.35 * sin(uTime * 2.4 + s * 90.0);' +
      '      col += vec3(0.85, 0.92, 1.0) * tw * uNight * smoothstep(0.05, 0.25, d.y);' +
      '    }' +
      '  }' +
      '  gl_FragColor = vec4(col, 1.0);' +
      '}'
    );

    // ─── 2) 3D 위성/다크 지도 + 원형 지평선 안개·페더링 + 항공기 그림자 셰이더 ───
    var groundProg = createProgram(
      'attribute vec3 aPos;' +
      'attribute vec2 aUv;' +
      'uniform mat4 uModel;' +
      'uniform mat4 uViewProj;' +
      'varying vec2 vUv;' +
      'varying vec3 vWorldPos;' +
      'void main(){' +
      '  vec4 wp = uModel * vec4(aPos, 1.0);' +
      '  vWorldPos = wp.xyz;' +
      '  vUv = aUv;' +
      '  gl_Position = uViewProj * wp;' +
      '}',
      'precision highp float;' +
      'varying vec2 vUv;' +
      'varying vec3 vWorldPos;' +
      'uniform sampler2D uTex;' +
      'uniform float uHasTex;' +
      'uniform float uNight;' +
      'uniform vec2 uShadowOffset;' +
      'uniform float uShadowAlpha;' +
      'uniform vec3 uFogColor;' +
      'uniform vec2 uFogRange;' +
      'uniform vec2 uAlphaRange;' +
      'float sdSegment(vec2 p, vec2 a, vec2 b){' +
      '  vec2 pa = p - a, ba = b - a;' +
      '  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);' +
      '  return length(pa - ba * h);' +
      '}' +
      'float planeShadowMask(vec2 p){' +
      '  vec2 sp = p - uShadowOffset;' +
      '  float dBody = sdSegment(sp, vec2(0.0, -1.28), vec2(0.0, 1.24)) - 0.14;' +
      '  float dWingL = sdSegment(sp, vec2(-0.08, -0.18), vec2(-1.22, 0.44)) - mix(0.24, 0.08, clamp(abs(sp.x) / 1.22, 0.0, 1.0));' +
      '  float dWingR = sdSegment(sp, vec2(0.08, -0.18), vec2(1.22, 0.44)) - mix(0.24, 0.08, clamp(abs(sp.x) / 1.22, 0.0, 1.0));' +
      '  float dTailL = sdSegment(sp, vec2(-0.04, 0.90), vec2(-0.46, 1.20)) - 0.09;' +
      '  float dTailR = sdSegment(sp, vec2(0.04, 0.90), vec2(0.46, 1.20)) - 0.09;' +
      '  float d = min(dBody, min(min(dWingL, dWingR), min(dTailL, dTailR)));' +
      '  return 1.0 - smoothstep(-0.02, 0.14, d);' +
      '}' +
      'void main(){' +
      '  vec2 wp = vWorldPos.xz;' +
      '  float dist = length(wp);' +
      '  float edgeAlpha = 1.0 - smoothstep(uAlphaRange.x, uAlphaRange.y, dist);' +
      '  if (edgeAlpha <= 0.002) discard;' +
      '  vec3 baseCol;' +
      '  if (uHasTex > 0.5) {' +
      '    baseCol = texture2D(uTex, vUv).rgb;' +
      '  } else {' +
      '    baseCol = mix(vec3(0.06, 0.25, 0.44), vec3(0.04, 0.09, 0.17), uNight);' +
      '  }' +
      '  if (uShadowAlpha > 0.01) {' +
      '    float sh = planeShadowMask(wp) * uShadowAlpha;' +
      '    baseCol *= (1.0 - sh * mix(0.50, 0.35, uNight));' +
      '  }' +
      '  float fog = smoothstep(uFogRange.x, uFogRange.y, dist);' +
      '  fog = fog * fog * (3.0 - 2.0 * fog);' +
      '  vec3 col = mix(baseCol, uFogColor, fog);' +
      '  gl_FragColor = vec4(col, edgeAlpha);' +
      '}'
    );

    // ─── 3) 실제 Boeing 777-300ER GLB PBR 셰이더 ───────────────────
    var glbProg = createProgram(
      'attribute vec3 aPos;' +
      'attribute vec3 aNorm;' +
      'uniform mat4 uModel;' +
      'uniform mat3 uNormalMat;' +
      'uniform mat4 uViewProj;' +
      'varying vec3 vNorm;' +
      'varying vec3 vWorldPos;' +
      'void main(){' +
      '  vec4 wp = uModel * vec4(aPos, 1.0);' +
      '  vWorldPos = wp.xyz;' +
      '  vNorm = normalize(uNormalMat * aNorm);' +
      '  gl_Position = uViewProj * wp;' +
      '}',
      'precision highp float;' +
      'varying vec3 vNorm;' +
      'varying vec3 vWorldPos;' +
      'uniform vec3 uBaseColor;' +
      'uniform float uMetallic;' +
      'uniform float uRoughness;' +
      'uniform vec3 uSunDir;' +
      'uniform vec3 uCamPos;' +
      'uniform float uNight;' +
      'void main(){' +
      '  vec3 n = normalize(vNorm);' +
      '  if (!gl_FrontFacing) n = -n;' +
      '  vec3 l = normalize(uSunDir);' +
      '  vec3 v = normalize(uCamPos - vWorldPos);' +
      '  vec3 h = normalize(l + v);' +
      '  float ndl = max(dot(n, l), 0.0);' +
      '  float ndh = max(dot(n, h), 0.0001);' +
      '  float hemi = 0.5 + 0.5 * n.y;' +
      '  vec3 skyAmb = mix(vec3(0.42, 0.58, 0.80), vec3(0.14, 0.24, 0.42), uNight);' +
      '  vec3 groundAmb = mix(vec3(0.20, 0.34, 0.52), vec3(0.06, 0.11, 0.20), uNight);' +
      '  vec3 ambient = mix(groundAmb, skyAmb, hemi) * mix(0.76, 0.65, uNight);' +
      '  vec3 sunLight = mix(vec3(1.12, 1.08, 1.02), vec3(0.72, 0.84, 1.0), uNight) * ndl * mix(0.88, 0.74, uNight);' +
      '  float shininess = mix(14.0, 92.0, clamp(1.0 - uRoughness, 0.0, 1.0));' +
      '  float specStrength = mix(0.24, 0.85, clamp(1.0 - uRoughness * 0.75 + uMetallic * 0.35, 0.0, 1.0));' +
      '  float spec = pow(ndh, shininess) * specStrength * mix(1.0, 0.78, uNight);' +
      '  vec3 specTint = mix(vec3(1.0), uBaseColor, uMetallic * 0.7);' +
      '  float rimF = max(0.0, 1.0 - max(dot(n, v), 0.0));' +
      '  float rim = rimF * rimF * rimF * mix(0.22, 0.38, uNight);' +
      '  vec3 col = uBaseColor * (ambient + sunLight) + specTint * spec + vec3(0.58, 0.80, 1.0) * rim;' +
      '  gl_FragColor = vec4(col, 1.0);' +
      '}'
    );

    // ─── 4) 폴백 프로시저럴 3D 기체 셰이더 ─────────────────────────
    var planeProg = createProgram(
      'attribute vec3 aPos;' +
      'attribute vec3 aNorm;' +
      'attribute vec3 aColor;' +
      'uniform mat4 uModel;' +
      'uniform mat4 uViewProj;' +
      'varying vec3 vNorm;' +
      'varying vec3 vWorldPos;' +
      'varying vec3 vColor;' +
      'void main(){' +
      '  vec4 wp = uModel * vec4(aPos, 1.0);' +
      '  vWorldPos = wp.xyz;' +
      '  vNorm = normalize(mat3(uModel) * aNorm);' +
      '  vColor = aColor;' +
      '  gl_Position = uViewProj * wp;' +
      '}',
      'precision highp float;' +
      'varying vec3 vNorm;' +
      'varying vec3 vWorldPos;' +
      'varying vec3 vColor;' +
      'uniform vec3 uSunDir;' +
      'uniform vec3 uCamPos;' +
      'uniform float uNight;' +
      'void main(){' +
      '  vec3 n = normalize(vNorm);' +
      '  if (!gl_FrontFacing) n = -n;' +
      '  vec3 l = normalize(uSunDir);' +
      '  vec3 v = normalize(uCamPos - vWorldPos);' +
      '  vec3 h = normalize(l + v);' +
      '  float ndl = max(dot(n, l), 0.0);' +
      '  float hemi = 0.5 + 0.5 * n.y;' +
      '  vec3 skyAmb = mix(vec3(0.32, 0.46, 0.68), vec3(0.12, 0.20, 0.36), uNight);' +
      '  vec3 groundAmb = mix(vec3(0.18, 0.32, 0.48), vec3(0.06, 0.10, 0.18), uNight);' +
      '  vec3 ambient = mix(groundAmb, skyAmb, hemi) * mix(0.72, 0.60, uNight);' +
      '  vec3 sunLight = mix(vec3(1.06, 1.02, 0.96), vec3(0.68, 0.80, 1.0), uNight) * ndl * mix(0.86, 0.72, uNight);' +
      '  float spec = pow(max(dot(n, h), 0.0001), 48.0) * mix(0.45, 0.38, uNight);' +
      '  float rimF = max(0.0, 1.0 - max(dot(n, v), 0.0));' +
      '  float rim = rimF * rimF * rimF * mix(0.22, 0.35, uNight);' +
      '  vec3 col = vColor * (ambient + sunLight) + vec3(spec) + vec3(0.55, 0.78, 1.0) * rim;' +
      '  gl_FragColor = vec4(col, 1.0);' +
      '}'
    );

    // ─── 5) 구름 · 비행운 · 항법등 빌보드 셰이더 ───────────────────
    var spriteProg = createProgram(
      'attribute vec2 aQuad;' +
      'uniform mat4 uViewProj;' +
      'uniform vec3 uCenter;' +
      'uniform vec3 uRight;' +
      'uniform vec3 uUp;' +
      'uniform vec2 uSize;' +
      'varying vec2 vUv;' +
      'void main(){' +
      '  vUv = aQuad * 0.5 + 0.5;' +
      '  vec3 wp = uCenter + uRight * (aQuad.x * uSize.x) + uUp * (aQuad.y * uSize.y);' +
      '  gl_Position = uViewProj * vec4(wp, 1.0);' +
      '}',
      'precision highp float;' +
      'varying vec2 vUv;' +
      'uniform vec4 uColor;' +
      'uniform float uMode;' +
      'void main(){' +
      '  vec2 p = vUv * 2.0 - 1.0;' +
      '  float r = length(p);' +
      '  if (r > 1.0) discard;' +
      '  if (uMode < 0.5) {' +
      '    float puff = exp(-r * r * 3.1);' +
      '    float edge = smoothstep(1.0, 0.18, r);' +
      '    float shade = 0.86 + 0.14 * clamp(-p.y * 0.6 + 0.4, 0.0, 1.0);' +
      '    gl_FragColor = vec4(uColor.rgb * shade, puff * edge * uColor.a);' +
      '  } else {' +
      '    float glow = exp(-r * r * 5.2);' +
      '    gl_FragColor = vec4(uColor.rgb, glow * uColor.a);' +
      '  }' +
      '}'
    );

    if (!skyProg || !groundProg || !glbProg || !planeProg || !spriteProg) {
      return null;
    }

    // ─── Uniform / Attribute 로케이션 1회 캐싱 (프레임당 동기 GPU 조회 0회) ───
    var skyLoc = {
      aPos: gl.getAttribLocation(skyProg, 'aPos'),
      uViewProj: gl.getUniformLocation(skyProg, 'uViewProj'),
      uSunDir: gl.getUniformLocation(skyProg, 'uSunDir'),
      uNight: gl.getUniformLocation(skyProg, 'uNight'),
      uTime: gl.getUniformLocation(skyProg, 'uTime')
    };
    var groundLoc = {
      aPos: gl.getAttribLocation(groundProg, 'aPos'),
      aUv: gl.getAttribLocation(groundProg, 'aUv'),
      uModel: gl.getUniformLocation(groundProg, 'uModel'),
      uViewProj: gl.getUniformLocation(groundProg, 'uViewProj'),
      uTex: gl.getUniformLocation(groundProg, 'uTex'),
      uHasTex: gl.getUniformLocation(groundProg, 'uHasTex'),
      uNight: gl.getUniformLocation(groundProg, 'uNight'),
      uShadowOffset: gl.getUniformLocation(groundProg, 'uShadowOffset'),
      uShadowAlpha: gl.getUniformLocation(groundProg, 'uShadowAlpha'),
      uFogColor: gl.getUniformLocation(groundProg, 'uFogColor'),
      uFogRange: gl.getUniformLocation(groundProg, 'uFogRange'),
      uAlphaRange: gl.getUniformLocation(groundProg, 'uAlphaRange')
    };
    var glbLoc = {
      aPos: gl.getAttribLocation(glbProg, 'aPos'),
      aNorm: gl.getAttribLocation(glbProg, 'aNorm'),
      uModel: gl.getUniformLocation(glbProg, 'uModel'),
      uNormalMat: gl.getUniformLocation(glbProg, 'uNormalMat'),
      uViewProj: gl.getUniformLocation(glbProg, 'uViewProj'),
      uBaseColor: gl.getUniformLocation(glbProg, 'uBaseColor'),
      uMetallic: gl.getUniformLocation(glbProg, 'uMetallic'),
      uRoughness: gl.getUniformLocation(glbProg, 'uRoughness'),
      uSunDir: gl.getUniformLocation(glbProg, 'uSunDir'),
      uCamPos: gl.getUniformLocation(glbProg, 'uCamPos'),
      uNight: gl.getUniformLocation(glbProg, 'uNight')
    };
    var planeLoc = {
      aPos: gl.getAttribLocation(planeProg, 'aPos'),
      aNorm: gl.getAttribLocation(planeProg, 'aNorm'),
      aColor: gl.getAttribLocation(planeProg, 'aColor'),
      uModel: gl.getUniformLocation(planeProg, 'uModel'),
      uViewProj: gl.getUniformLocation(planeProg, 'uViewProj'),
      uSunDir: gl.getUniformLocation(planeProg, 'uSunDir'),
      uCamPos: gl.getUniformLocation(planeProg, 'uCamPos'),
      uNight: gl.getUniformLocation(planeProg, 'uNight')
    };
    var spriteLoc = {
      aQuad: gl.getAttribLocation(spriteProg, 'aQuad'),
      uViewProj: gl.getUniformLocation(spriteProg, 'uViewProj'),
      uCenter: gl.getUniformLocation(spriteProg, 'uCenter'),
      uRight: gl.getUniformLocation(spriteProg, 'uRight'),
      uUp: gl.getUniformLocation(spriteProg, 'uUp'),
      uSize: gl.getUniformLocation(spriteProg, 'uSize'),
      uColor: gl.getUniformLocation(spriteProg, 'uColor'),
      uMode: gl.getUniformLocation(spriteProg, 'uMode')
    };

    // ─── 내장 glTF 2.0 바이너리(.glb) 파서 (Boeing 777-300ER) ─────
    function linearToSrgb(c) {
      return Math.pow(Math.max(0, Math.min(1, c)), 1.0 / 2.2);
    }

    function loadGlbArrayBuffer(arrayBuf) {
      if (destroyed || !arrayBuf || arrayBuf.byteLength < 20) return;
      try {
        var dv = new DataView(arrayBuf);
        if (dv.getUint32(0, true) !== 0x46546C67) return; // 'glTF'
        var jsonLen = dv.getUint32(12, true);
        var jsonBytes = new Uint8Array(arrayBuf, 20, jsonLen);
        var jsonText = typeof TextDecoder !== 'undefined'
          ? new TextDecoder('utf-8').decode(jsonBytes)
          : String.fromCharCode.apply(null, Array.prototype.slice.call(jsonBytes));
        var gltf = JSON.parse(jsonText);

        var binHeaderOff = 20 + jsonLen;
        if (binHeaderOff + 8 > arrayBuf.byteLength) return;
        var binOff = binHeaderOff + 8;

        var sceneIdx = gltf.scene || 0;
        var rootNodes = (gltf.scenes && gltf.scenes[sceneIdx] && gltf.scenes[sceneIdx].nodes) || [];
        var parts = [];
        var minB = [Infinity, Infinity, Infinity];
        var maxB = [-Infinity, -Infinity, -Infinity];

        function readAccessorTyped(accIdx) {
          var acc = gltf.accessors[accIdx];
          var bv = gltf.bufferViews[acc.bufferView];
          var baseOff = binOff + (bv.byteOffset || 0) + (acc.byteOffset || 0);
          var numComp = acc.type === 'VEC3' ? 3 : acc.type === 'VEC2' ? 2 : acc.type === 'VEC4' ? 4 : 1;
          var count = acc.count;
          var total = count * numComp;
          var stride = bv.byteStride || 0;

          if (acc.componentType === 5126) {
            var elemBytes = numComp * 4;
            if (!stride || stride === elemBytes) {
              if ((baseOff & 3) === 0) {
                return new Float32Array(arrayBuf, baseOff, total);
              }
              var alignedF = new Float32Array(total);
              for (var fi = 0; fi < total; fi++) {
                alignedF[fi] = dv.getFloat32(baseOff + fi * 4, true);
              }
              return alignedF;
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
            var elemBytes16 = numComp * 2;
            if (!stride || stride === elemBytes16) {
              if ((baseOff & 1) === 0) {
                return new Uint16Array(arrayBuf, baseOff, total);
              }
              var aligned16 = new Uint16Array(total);
              for (var si = 0; si < total; si++) {
                aligned16[si] = dv.getUint16(baseOff + si * 2, true);
              }
              return aligned16;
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
            var elemBytes32 = numComp * 4;
            var step32 = stride && stride > elemBytes32 ? stride : elemBytes32;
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

        function walkNode(nodeIdx, parentMat) {
          var node = gltf.nodes[nodeIdx];
          if (!node) return;
          var worldMat = mat4Multiply(parentMat, mat4FromNode(node));

          if (node.mesh !== undefined && gltf.meshes && gltf.meshes[node.mesh]) {
            var mesh = gltf.meshes[node.mesh];
            for (var pi = 0; pi < (mesh.primitives || []).length; pi++) {
              var prim = mesh.primitives[pi];
              if (!prim.attributes || prim.attributes.POSITION === undefined) continue;
              var posArr = readAccessorTyped(prim.attributes.POSITION);
              var normArr = prim.attributes.NORMAL !== undefined
                ? readAccessorTyped(prim.attributes.NORMAL)
                : null;
              var idxArr = prim.indices !== undefined ? readAccessorTyped(prim.indices) : null;
              if (!posArr || !idxArr) continue;

              // 정규화 바운딩 박스 누적
              var posAcc = gltf.accessors[prim.attributes.POSITION];
              if (posAcc && posAcc.min && posAcc.max) {
                for (var bx = 0; bx < 2; bx++) {
                  for (var by = 0; by < 2; by++) {
                    for (var bz = 0; bz < 2; bz++) {
                      var wp = xformPoint(worldMat, [
                        bx ? posAcc.max[0] : posAcc.min[0],
                        by ? posAcc.max[1] : posAcc.min[1],
                        bz ? posAcc.max[2] : posAcc.min[2]
                      ]);
                      for (var ai = 0; ai < 3; ai++) {
                        if (wp[ai] < minB[ai]) minB[ai] = wp[ai];
                        if (wp[ai] > maxB[ai]) maxB[ai] = wp[ai];
                      }
                    }
                  }
                }
              }

              var vb = gl.createBuffer();
              gl.bindBuffer(gl.ARRAY_BUFFER, vb);
              gl.bufferData(gl.ARRAY_BUFFER, posArr, gl.STATIC_DRAW);

              var nb = gl.createBuffer();
              gl.bindBuffer(gl.ARRAY_BUFFER, nb);
              gl.bufferData(gl.ARRAY_BUFFER, normArr || posArr, gl.STATIC_DRAW);

              var ib = gl.createBuffer();
              gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
              gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idxArr, gl.STATIC_DRAW);

              var mat = prim.material !== undefined && gltf.materials ? gltf.materials[prim.material] : null;
              var pbr = (mat && mat.pbrMetallicRoughness) || {};
              var bcf = pbr.baseColorFactor || [0.88, 0.90, 0.94, 1.0];
              var srgb = [linearToSrgb(bcf[0]), linearToSrgb(bcf[1]), linearToSrgb(bcf[2])];
              var metallic = typeof pbr.metallicFactor === 'number' ? pbr.metallicFactor : 0.1;
              var roughness = typeof pbr.roughnessFactor === 'number' ? pbr.roughnessFactor : 0.5;

              parts.push({
                vb: vb,
                nb: nb,
                ib: ib,
                count: idxArr.length,
                localMat: worldMat,
                baseColor: srgb,
                metallic: metallic,
                roughness: roughness
              });
            }
          }

          var children = node.children || [];
          for (var ci2 = 0; ci2 < children.length; ci2++) {
            walkNode(children[ci2], worldMat);
          }
        }

        var idMat = mat4Create();
        for (var ri = 0; ri < rootNodes.length; ri++) {
          walkNode(rootNodes[ri], idMat);
        }
        if (parts.length === 0) return;

        // 중심 정렬 + 크기 정규화 (길이 2.75) + 기수(-X)를 전방(-Z)으로 회전 (+90° Y)
        var cx = (minB[0] + maxB[0]) * 0.5;
        var cy = (minB[1] + maxB[1]) * 0.5;
        var cz = (minB[2] + maxB[2]) * 0.5;
        var spanX = maxB[0] - minB[0];
        var spanZ = maxB[2] - minB[2];
        var maxSpan = Math.max(spanX, spanZ, 0.001);
        var normScale = 2.75 / maxSpan;
        var centerMat = mat4Translate(-cx, -cy, -cz);
        var scaleMat = mat4Scale(normScale, normScale, normScale);
        // -X 기수 -> -Z 전방: rotateY(-90°)는 (-1, 0, 0) -> (0, 0, -1)!
        var alignMat = mat4RotateY(-Math.PI * 0.5);
        var normMat = mat4Multiply(alignMat, mat4Multiply(scaleMat, centerMat));

        // 기존 모델이 있으면 GPU 버퍼 정리
        if (glbModel && glbModel.parts) {
          for (var oi = 0; oi < glbModel.parts.length; oi++) {
            gl.deleteBuffer(glbModel.parts[oi].vb);
            gl.deleteBuffer(glbModel.parts[oi].nb);
            gl.deleteBuffer(glbModel.parts[oi].ib);
          }
        }
        glbModel = { parts: parts, normMat: normMat };
      } catch (_err) {
        // GLB 파싱 실패 시 프로시저럴 3D 기체 폴백 유지
      }
    }

    function maybeFetchModel(url) {
      if (glbModel || glbFetchStarted || !url || typeof fetch !== 'function') return;
      glbFetchStarted = true;
      fetch(url)
        .then(function (res) {
          if (!res.ok) throw new Error('status ' + res.status);
          return res.arrayBuffer();
        })
        .then(function (buf) {
          loadGlbArrayBuffer(buf);
        })
        .catch(function () {
          // 오프라인·네트워크 오류 시 폴백 기체 유지
        });
    }

    // ─── 기하 메쉬 빌더 (하늘 구, 타일 사각형, 빌보드, 폴백 3D 기체) ───
    function buildSphere(radius, latSeg, lonSeg) {
      var verts = [], idx = [];
      for (var y = 0; y <= latSeg; y++) {
        var theta = (y / latSeg) * Math.PI;
        for (var x = 0; x <= lonSeg; x++) {
          var phi = (x / lonSeg) * Math.PI * 2;
          verts.push(
            -radius * Math.cos(phi) * Math.sin(theta),
             radius * Math.cos(theta),
             radius * Math.sin(phi) * Math.sin(theta)
          );
        }
      }
      for (var y2 = 0; y2 < latSeg; y2++) {
        for (var x2 = 0; x2 < lonSeg; x2++) {
          var a = y2 * (lonSeg + 1) + x2;
          var b = a + lonSeg + 1;
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
      var vb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
      var ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
      return { vb: vb, ib: ib, count: idx.length };
    }

    var skyMesh = buildSphere(180, 18, 28);

    var tileVb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, tileVb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -0.5, 0, -0.5,  0, 0,
       0.5, 0, -0.5,  1, 0,
       0.5, 0,  0.5,  1, 1,
      -0.5, 0, -0.5,  0, 0,
       0.5, 0,  0.5,  1, 1,
      -0.5, 0,  0.5,  0, 1
    ]), gl.STATIC_DRAW);

    var spriteVb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, spriteVb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1,  1, -1,  1,  1,
      -1, -1,  1,  1, -1,  1
    ]), gl.STATIC_DRAW);

    // 폴백 경량 쌍발 여객기 (GLB 로딩 완료 전 / 오프라인 표시용)
    function buildFallbackAirlinerMesh() {
      var pos = [], norm = [], col = [];
      function pushTri(a, b, c, color) {
        var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        var vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        var len = Math.hypot(nx, ny, nz) || 1;
        nx /= len; ny /= len; nz /= len;
        pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
        norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
        col.push(color[0], color[1], color[2], color[0], color[1], color[2], color[0], color[1], color[2]);
      }
      function pushQuad(a, b, c, d, color) { pushTri(a, b, c, color); pushTri(a, c, d, color); }

      var rings = [
        { z: -1.32, rx: 0.004, ry: 0.004, cy: -0.025 },
        { z: -1.24, rx: 0.055, ry: 0.048, cy: -0.020 },
        { z: -1.12, rx: 0.105, ry: 0.095, cy: -0.010 },
        { z: -0.92, rx: 0.145, ry: 0.138, cy:  0.000 },
        { z: -0.68, rx: 0.156, ry: 0.154, cy:  0.004 },
        { z:  0.50, rx: 0.156, ry: 0.154, cy:  0.004 },
        { z:  0.86, rx: 0.128, ry: 0.126, cy:  0.018 },
        { z:  1.14, rx: 0.068, ry: 0.074, cy:  0.036 },
        { z:  1.30, rx: 0.012, ry: 0.018, cy:  0.048 }
      ];
      var segs = 18;
      for (var r = 0; r < rings.length - 1; r++) {
        var r0 = rings[r], r1 = rings[r + 1];
        for (var s = 0; s < segs; s++) {
          var a0 = (s / segs) * Math.PI * 2, a1 = ((s + 1) / segs) * Math.PI * 2;
          var p00 = [Math.cos(a0) * r0.rx, r0.cy + Math.sin(a0) * r0.ry, r0.z];
          var p10 = [Math.cos(a1) * r0.rx, r0.cy + Math.sin(a1) * r0.ry, r0.z];
          var p11 = [Math.cos(a1) * r1.rx, r1.cy + Math.sin(a1) * r1.ry, r1.z];
          var p01 = [Math.cos(a0) * r1.rx, r1.cy + Math.sin(a0) * r1.ry, r1.z];
          var sinM = Math.sin((a0 + a1) * 0.5);
          var c = sinM > -0.18 ? [0.95, 0.96, 0.98] : [0.76, 0.80, 0.85];
          if (r === 2 && sinM > 0.18 && sinM < 0.72) c = [0.09, 0.13, 0.21];
          pushQuad(p00, p01, p11, p10, c);
        }
      }
      function addWing(sign, rfz, rbz, tfz, tbz, rx0, tx0, ry0, ty0, rt, tt, topC, botC) {
        var rx = sign * rx0, tx = sign * tx0;
        var rL = [rx, ry0, rfz], rT = [rx, ry0 + rt, rfz * 0.65 + rbz * 0.35], rB = [rx, ry0, rbz], rD = [rx, ry0 - rt * 0.45, rfz * 0.65 + rbz * 0.35];
        var tL = [tx, ty0, tfz], tT = [tx, ty0 + tt, tfz * 0.65 + tbz * 0.35], tB = [tx, ty0, tbz], tD = [tx, ty0 - tt * 0.45, tfz * 0.65 + tbz * 0.35];
        if (sign > 0) {
          pushQuad(rL, tL, tT, rT, topC); pushQuad(rT, tT, tB, rB, topC);
          pushQuad(rB, tB, tD, rD, botC); pushQuad(rD, tD, tL, rL, botC);
        } else {
          pushQuad(rL, rT, tT, tL, topC); pushQuad(rT, rB, tB, tT, topC);
          pushQuad(rB, rD, tD, tB, botC); pushQuad(rD, rL, tL, tD, botC);
        }
      }
      var wTop = [0.89, 0.91, 0.95], wBot = [0.70, 0.74, 0.80];
      for (var side = -1; side <= 1; side += 2) {
        addWing(side, -0.32, 0.24, 0.36, 0.56, 0.12, 1.24, -0.02, 0.08, 0.048, 0.015, wTop, wBot);
        addWing(side, 0.86, 1.14, 1.13, 1.28, 0.06, 0.48, 0.04, 0.08, 0.022, 0.008, wTop, wBot);
      }
      var tWhite = [0.95, 0.96, 0.98], tBlue = [0.16, 0.42, 0.74];
      for (var fs = -1; fs <= 1; fs += 2) {
        var b0 = [fs * 0.024, 0.06, 0.76], b1 = [fs * 0.024, 0.06, 1.24];
        var t0 = [fs * 0.010, 0.54, 1.12], t1 = [fs * 0.010, 0.54, 1.30];
        if (fs > 0) pushQuad(b0, b1, t1, t0, tBlue); else pushQuad(b0, t0, t1, b1, tWhite);
      }
      var vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
      var nb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, nb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(norm), gl.STATIC_DRAW);
      var cb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, cb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(col), gl.STATIC_DRAW);
      return { vb: vb, nb: nb, cb: cb, count: pos.length / 3 };
    }

    var fallbackPlaneMesh = buildFallbackAirlinerMesh();

    // ─── 실시간 ArcGIS 위성/다크 지도 타일 캐시 (2단계 LOD: 원거리 줌10 + 근거리 줌12) ───
    var tileCache = {};
    var tileOrder = [];
    var MAX_TILES = 110;
    var TILE_ZOOM = 12;
    var TILE_ZOOM_FAR = 10;
    var TILE_WORLD_SIZE = 12.2;
    var TILE_WORLD_SIZE_FAR = TILE_WORLD_SIZE * 4.0;

    function createPlaceholderTex() {
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([14, 58, 102, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex;
    }

    var fallbackTex = createPlaceholderTex();

    function getMapTile(style, z, x, y) {
      var n = Math.pow(2, z);
      var wx = ((x % n) + n) % n;
      var wy = Math.max(0, Math.min(n - 1, y));
      var key = style + ':' + z + ':' + wx + ':' + wy;
      var entry = tileCache[key];
      if (entry) return entry;

      entry = { tex: null, loaded: false, failed: false };
      tileCache[key] = entry;
      tileOrder.push(key);
      if (tileOrder.length > MAX_TILES) {
        var oldKey = tileOrder.shift();
        var old = tileCache[oldKey];
        if (old && old.tex) gl.deleteTexture(old.tex);
        delete tileCache[oldKey];
      }

      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        if (destroyed || !tileCache[key]) return;
        try {
          var tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          if (img.width === 256 && img.height === 256) {
            gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          } else {
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          }
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          entry.tex = tex;
          entry.loaded = true;
        } catch (_err) {
          entry.failed = true;
        }
      };
      img.onerror = function () { entry.failed = true; };
      img.src = style === 'dark'
        ? 'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/' + z + '/' + wy + '/' + wx
        : 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + z + '/' + wy + '/' + wx;
      return entry;
    }

    // ─── 입체 구름 레이어 (항공기와 고해상도 지구 지표면 사이 고도에 배치) ───
    var clouds = [];
    for (var ci = 0; ci < 34; ci++) {
      var angle = (ci * 2.39996) % (Math.PI * 2);
      var rad = 2.8 + (ci % 9) * 3.1 + Math.sin(ci * 1.7) * 1.6;
      clouds.push({
        x: Math.cos(angle) * rad,
        y: -2.2 - (ci % 5) * 0.48,
        z: Math.sin(angle) * rad * 1.35,
        sx: 1.45 + (ci % 4) * 0.55,
        sy: 0.58 + (ci % 3) * 0.22,
        alpha: 0.26 + (ci % 4) * 0.07
      });
    }

    // ─── 좌표 계산 헬퍼 ────────────────────────────────────────────
    function toVec(lat, lng) {
      var phi = lat * DEG, lam = lng * DEG;
      return [Math.cos(phi) * Math.cos(lam), Math.cos(phi) * Math.sin(lam), Math.sin(phi)];
    }

    function slerpLatLng(lat1, lng1, lat2, lng2, t) {
      var a = toVec(lat1, lng1), b = toVec(lat2, lng2);
      var dot = Math.max(-1, Math.min(1, a[0]*b[0] + a[1]*b[1] + a[2]*b[2]));
      var omega = Math.acos(dot);
      if (omega < 1e-5) return { lat: lat1, lng: lng1 };
      var sinO = Math.sin(omega);
      var w1 = Math.sin((1 - t) * omega) / sinO;
      var w2 = Math.sin(t * omega) / sinO;
      var x = w1 * a[0] + w2 * b[0], y = w1 * a[1] + w2 * b[1], z = w1 * a[2] + w2 * b[2];
      return {
        lat: Math.atan2(z, Math.sqrt(x*x + y*y)) * (180 / Math.PI),
        lng: Math.atan2(y, x) * (180 / Math.PI)
      };
    }

    function calcHeading(lat1, lng1, lat2, lng2) {
      var p1 = lat1 * DEG, p2 = lat2 * DEG, dl = (lng2 - lng1) * DEG;
      var y = Math.sin(dl) * Math.cos(p2);
      var x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
      return (Math.atan2(y, x) * (180 / Math.PI) + 360) % 360;
    }

    function latLngToTileFloat(lat, lng, z) {
      var n = Math.pow(2, z);
      var clampedLat = Math.max(-85, Math.min(85, lat));
      var latRad = clampedLat * DEG;
      var fx = ((lng + 180) / 360) * n;
      var fy = (1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) * 0.5 * n;
      return { fx: fx, fy: fy };
    }

    // ─── 터치·마우스 360° 스와이프 & 핀치/휠 줌 이벤트 ──────────────
    var isDragging = false;
    var lastX = 0, lastY = 0;
    var lastPinchDist = 0;

    function onPointerDown(e) {
      if (!active || e.pointerType === 'touch') return;
      isDragging = true;
      userInteracted = true;
      lastX = e.clientX;
      lastY = e.clientY;
      if (canvas.setPointerCapture && e.pointerId !== undefined) {
        try { canvas.setPointerCapture(e.pointerId); } catch (_e) {}
      }
    }

    function onPointerMove(e) {
      if (!active || !isDragging || e.pointerType === 'touch') return;
      var dx = e.clientX - lastX;
      var dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      targetYaw -= dx * 0.0085;
      targetPitch = Math.max(0.08, Math.min(1.545, targetPitch + dy * 0.0078));
    }

    function onPointerUp() { isDragging = false; }

    function onTouchStart(e) {
      if (!active) return;
      userInteracted = true;
      if (e.touches.length === 1) {
        isDragging = true;
        lastX = e.touches[0].clientX;
        lastY = e.touches[0].clientY;
        lastPinchDist = 0;
      } else if (e.touches.length >= 2) {
        isDragging = false;
        var dx = e.touches[0].clientX - e.touches[1].clientX;
        var dy = e.touches[0].clientY - e.touches[1].clientY;
        lastPinchDist = Math.hypot(dx, dy);
      }
    }

    function onTouchMove(e) {
      if (!active) return;
      e.preventDefault();
      if (e.touches.length === 1 && isDragging) {
        var dx = e.touches[0].clientX - lastX;
        var dy = e.touches[0].clientY - lastY;
        lastX = e.touches[0].clientX;
        lastY = e.touches[0].clientY;
        targetYaw -= dx * 0.0095;
        targetPitch = Math.max(0.08, Math.min(1.545, targetPitch + dy * 0.0085));
      } else if (e.touches.length >= 2) {
        var pdx = e.touches[0].clientX - e.touches[1].clientX;
        var pdy = e.touches[0].clientY - e.touches[1].clientY;
        var dist = Math.hypot(pdx, pdy);
        if (lastPinchDist > 10 && dist > 10) {
          targetDist = Math.max(MIN_CAM_DIST, Math.min(MAX_CAM_DIST, targetDist * (lastPinchDist / dist)));
        }
        lastPinchDist = dist;
      }
    }

    function onTouchEnd(e) {
      if (e.touches.length === 0) {
        isDragging = false;
        lastPinchDist = 0;
      } else if (e.touches.length === 1) {
        isDragging = true;
        lastX = e.touches[0].clientX;
        lastY = e.touches[0].clientY;
        lastPinchDist = 0;
      }
    }

    function onWheel(e) {
      if (!active) return;
      e.preventDefault();
      userInteracted = true;
      var dy = Math.max(-120, Math.min(120, e.deltaY));
      targetDist = Math.max(MIN_CAM_DIST, Math.min(MAX_CAM_DIST, targetDist * Math.exp(dy * 0.0028)));
    }

    if (window.PointerEvent) {
      canvas.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    } else {
      canvas.addEventListener('mousedown', onPointerDown);
      window.addEventListener('mousemove', onPointerMove);
      window.addEventListener('mouseup', onPointerUp);
    }
    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: true });
    canvas.addEventListener('wheel', onWheel, { passive: false });

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = canvas.clientWidth || window.innerWidth;
      var h = canvas.clientHeight || window.innerHeight;
      var pw = Math.max(1, Math.floor(w * dpr));
      var ph = Math.max(1, Math.floor(h * dpr));
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    function drawBillboard(center, right, up, sx, sy, rgba, mode) {
      gl.uniform3fv(spriteLoc.uCenter, center);
      gl.uniform3fv(spriteLoc.uRight, right);
      gl.uniform3fv(spriteLoc.uUp, up);
      gl.uniform2f(spriteLoc.uSize, sx, sy);
      gl.uniform4f(spriteLoc.uColor, rgba[0], rgba[1], rgba[2], rgba[3]);
      gl.uniform1f(spriteLoc.uMode, mode);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    function renderFrame(now) {
      if (!active || destroyed) return;
      rafId = window.requestAnimationFrame(renderFrame);

      var dt = lastFrameTime ? Math.min(0.05, (now - lastFrameTime) * 0.001) : 0.016;
      lastFrameTime = now;
      simTime += dt;
      enterElapsed += dt;

      resize();

      // 자연스러운 순항 안정화 진입 이징 (2.2초 동안 부드럽게 수평 안정화 + 카메라 정착)
      var enterT = Math.min(1.0, enterElapsed / 2.2);
      var easeOut = 1.0 - Math.pow(1.0 - enterT, 3.0);
      var remain = 1.0 - easeOut;

      var damp = 1.0 - Math.exp(-dt * (userInteracted ? 11.0 : 4.2));
      camYaw += (targetYaw - camYaw) * damp;
      camPitch += (targetPitch - camPitch) * damp;
      camDist += (targetDist - camDist) * damp;

      // 60fps 연속 진행률 보간: 1초 단위 progress 업데이트 사이의 지면 순간이동 제거
      var targetProg = Math.max(0, Math.min(1, Number(st.progress) || 0));
      if (!smoothInitialized) {
        smoothProgress = targetProg;
        smoothInitialized = true;
      } else {
        if (st.running && !st.arrived && st.flightSeconds > 0) {
          smoothProgress = Math.min(1, smoothProgress + dt / st.flightSeconds);
        }
        var progDiff = targetProg - smoothProgress;
        if (Math.abs(progDiff) > 0.04) {
          smoothProgress = targetProg;
        } else {
          smoothProgress += progDiff * (1.0 - Math.exp(-dt * 3.5));
        }
      }

      var cruiseSpeed = st.arrived ? 0.0 : (st.running ? 0.042 : 0.012);
      visualDriftTiles += cruiseSpeed * dt;

      var t = Math.max(0, Math.min(1, smoothProgress));
      var pos = slerpLatLng(st.fromLat, st.fromLng, st.toLat, st.toLng, t);
      var nextPos = slerpLatLng(st.fromLat, st.fromLng, st.toLat, st.toLng, Math.min(1, t + 0.02));
      var prevPos = slerpLatLng(st.fromLat, st.fromLng, st.toLat, st.toLng, Math.max(0, t - 0.02));
      var headingDeg = t < 0.98
        ? calcHeading(pos.lat, pos.lng, nextPos.lat, nextPos.lng)
        : calcHeading(prevPos.lat, prevPos.lng, pos.lat, pos.lng);
      var headingRad = headingDeg * DEG;

      var isNight = st.mapStyle === 'dark' ? 1.0 : 0.0;
      var sunDir = isNight > 0.5 ? [0.42, 0.56, -0.71] : [0.46, 0.64, -0.61];
      var fogColor = isNight > 0.5 ? [0.12, 0.21, 0.36] : [0.76, 0.89, 0.98];
      var groundY = 7.4;

      var cosP = Math.cos(camPitch), sinP = Math.sin(camPitch);
      var camEye = [
        Math.sin(camYaw) * cosP * camDist,
        sinP * camDist,
        Math.cos(camYaw) * cosP * camDist
      ];
      var aspect = canvas.width / Math.max(1, canvas.height);
      var proj = mat4Perspective(45 * DEG, aspect, 0.1, 280.0);
      var view = mat4LookAt(camEye, [0, -0.02, 0], [0, 1, 0]);
      var viewProj = mat4Multiply(proj, view);
      var camRight = [view[0], view[4], view[8]];
      var camUp = [view[1], view[5], view[9]];

      gl.clearColor(fogColor[0], fogColor[1], fogColor[2], 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // ── PASS 1: 360° 대기 산란 하늘 돔 ──────────────────────────
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.useProgram(skyProg);
      var skyView = mat4LookAt([0, 0, 0], [-camEye[0], -camEye[1], -camEye[2]], [0, 1, 0]);
      gl.uniformMatrix4fv(skyLoc.uViewProj, false, mat4Multiply(proj, skyView));
      gl.uniform3fv(skyLoc.uSunDir, sunDir);
      gl.uniform1f(skyLoc.uNight, isNight);
      gl.uniform1f(skyLoc.uTime, simTime);
      gl.bindBuffer(gl.ARRAY_BUFFER, skyMesh.vb);
      gl.enableVertexAttribArray(skyLoc.aPos);
      gl.vertexAttribPointer(skyLoc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, skyMesh.ib);
      gl.drawElements(gl.TRIANGLES, skyMesh.count, gl.UNSIGNED_SHORT, 0);
      gl.disableVertexAttribArray(skyLoc.aPos);

      // ── PASS 2: 2단계 LOD 지면 (원거리 줌10 지평선 링 + 근거리 줌12 고해상도 링) ──
      // 원형 대기 안개 + 알파 페더링으로 직선 타일 경계를 완전히 없애고 지평선까지 자연스럽게 확장한다.
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(groundProg);

      var tileStyle = st.mapStyle === 'dark' ? 'dark' : 'satellite';
      var baseTile = latLngToTileFloat(pos.lat, pos.lng, TILE_ZOOM);
      var fx = baseTile.fx + Math.sin(headingRad) * visualDriftTiles;
      var fy = baseTile.fy - Math.cos(headingRad) * visualDriftTiles;
      var cx = Math.floor(fx), cy = Math.floor(fy);
      var fracX = fx - cx, fracY = fy - cy;

      var fxFar = fx * 0.25;
      var fyFar = fy * 0.25;
      var cxFar = Math.floor(fxFar), cyFar = Math.floor(fyFar);
      var fracXFar = fxFar - cxFar, fracYFar = fyFar - cyFar;

      var shadowOffX = -sunDir[0] * 1.15;
      var shadowOffZ = -sunDir[2] * 1.15;

      gl.uniformMatrix4fv(groundLoc.uViewProj, false, viewProj);
      gl.uniform1f(groundLoc.uNight, isNight);
      gl.uniform2f(groundLoc.uShadowOffset, shadowOffX, shadowOffZ);
      gl.uniform3fv(groundLoc.uFogColor, fogColor);
      gl.uniform1i(groundLoc.uTex, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, tileVb);
      gl.enableVertexAttribArray(groundLoc.aPos);
      gl.enableVertexAttribArray(groundLoc.aUv);
      gl.vertexAttribPointer(groundLoc.aPos, 3, gl.FLOAT, false, 20, 0);
      gl.vertexAttribPointer(groundLoc.aUv, 2, gl.FLOAT, false, 20, 12);

      var rotWorld = mat4RotateY(headingRad);
      var scaleTileFar = mat4Scale(TILE_WORLD_SIZE_FAR, 1, TILE_WORLD_SIZE_FAR);
      var scaleTileNear = mat4Scale(TILE_WORLD_SIZE, 1, TILE_WORLD_SIZE);

      gl.activeTexture(gl.TEXTURE0);

      // 2-A) 원거리 지평선 링 (줌 10, 가시 반경 ~95, 대기 안개 24~84 + 알파 페더링 70~95)
      gl.uniform1f(groundLoc.uShadowAlpha, 0.0);
      gl.uniform2f(groundLoc.uFogRange, 24.0, 84.0);
      gl.uniform2f(groundLoc.uAlphaRange, 70.0, 95.0);
      for (var fdz = -2; fdz <= 2; fdz++) {
        for (var fdx = -2; fdx <= 2; fdx++) {
          var farTile = getMapTile(tileStyle, TILE_ZOOM_FAR, cxFar + fdx, cyFar + fdz);
          gl.bindTexture(gl.TEXTURE_2D, farTile.loaded && farTile.tex ? farTile.tex : fallbackTex);
          gl.uniform1f(groundLoc.uHasTex, farTile.loaded && farTile.tex ? 1.0 : 0.0);
          var farX = (fdx + 0.5 - fracXFar) * TILE_WORLD_SIZE_FAR;
          var farZ = (fdz + 0.5 - fracYFar) * TILE_WORLD_SIZE_FAR;
          var fm = mat4Multiply(rotWorld, mat4Multiply(mat4Translate(farX, -groundY, farZ), scaleTileFar));
          gl.uniformMatrix4fv(groundLoc.uModel, false, fm);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }
      }

      // 2-B) 근거리 고해상도 링 (줌 12, 반경 17.5~23.8에서 원거리 링으로 이음새 없이 블렌딩)
      gl.uniform1f(groundLoc.uShadowAlpha, 0.85 * easeOut);
      gl.uniform2f(groundLoc.uFogRange, 24.0, 84.0);
      gl.uniform2f(groundLoc.uAlphaRange, 17.5, 23.8);
      for (var dz = -2; dz <= 2; dz++) {
        for (var dx = -2; dx <= 2; dx++) {
          var tile = getMapTile(tileStyle, TILE_ZOOM, cx + dx, cy + dz);
          gl.bindTexture(gl.TEXTURE_2D, tile.loaded && tile.tex ? tile.tex : fallbackTex);
          gl.uniform1f(groundLoc.uHasTex, tile.loaded && tile.tex ? 1.0 : 0.0);
          var localX = (dx + 0.5 - fracX) * TILE_WORLD_SIZE;
          var localZ = (dz + 0.5 - fracY) * TILE_WORLD_SIZE;
          var m = mat4Multiply(rotWorld, mat4Multiply(mat4Translate(localX, -groundY, localZ), scaleTileNear));
          gl.uniformMatrix4fv(groundLoc.uModel, false, m);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }
      }
      gl.disableVertexAttribArray(groundLoc.aPos);
      gl.disableVertexAttribArray(groundLoc.aUv);

      // ── PASS 3: Boeing 777-300ER 3D 기체 (자연스러운 상승 안정화 -> 순항 모션) ──
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      var enterY = -0.42 * remain;
      var enterZ = 1.45 * remain;
      var enterPitch = (6.5 * DEG) * remain;
      var enterRoll = (-7.5 * DEG) * remain;
      var cruiseBank = Math.sin(simTime * 0.65) * 0.036 * easeOut;
      var cruisePitch = Math.sin(simTime * 1.1) * 0.015 * easeOut;
      var hoverY = enterY + Math.sin(simTime * 1.35) * 0.038 * easeOut;

      var planeModel = mat4Multiply(
        mat4Translate(0, hoverY, enterZ),
        mat4Multiply(mat4RotateZ(enterRoll + cruiseBank), mat4RotateX(enterPitch + cruisePitch))
      );

      if (glbModel && glbModel.parts && glbModel.parts.length > 0) {
        gl.useProgram(glbProg);
        gl.uniformMatrix4fv(glbLoc.uViewProj, false, viewProj);
        gl.uniform3fv(glbLoc.uSunDir, sunDir);
        gl.uniform3fv(glbLoc.uCamPos, camEye);
        gl.uniform1f(glbLoc.uNight, isNight);

        var baseModel = mat4Multiply(planeModel, glbModel.normMat);
        gl.enableVertexAttribArray(glbLoc.aPos);
        gl.enableVertexAttribArray(glbLoc.aNorm);
        for (var pi2 = 0; pi2 < glbModel.parts.length; pi2++) {
          var part = glbModel.parts[pi2];
          var pm = mat4Multiply(baseModel, part.localMat);
          gl.uniformMatrix4fv(glbLoc.uModel, false, pm);
          gl.uniformMatrix3fv(glbLoc.uNormalMat, false, mat3InverseTranspose(pm));
          gl.uniform3fv(glbLoc.uBaseColor, part.baseColor);
          gl.uniform1f(glbLoc.uMetallic, part.metallic);
          gl.uniform1f(glbLoc.uRoughness, part.roughness);
          gl.bindBuffer(gl.ARRAY_BUFFER, part.vb);
          gl.vertexAttribPointer(glbLoc.aPos, 3, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, part.nb);
          gl.vertexAttribPointer(glbLoc.aNorm, 3, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part.ib);
          gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_SHORT, 0);
        }
        gl.disableVertexAttribArray(glbLoc.aPos);
        gl.disableVertexAttribArray(glbLoc.aNorm);
      } else {
        gl.useProgram(planeProg);
        gl.uniformMatrix4fv(planeLoc.uModel, false, planeModel);
        gl.uniformMatrix4fv(planeLoc.uViewProj, false, viewProj);
        gl.uniform3fv(planeLoc.uSunDir, sunDir);
        gl.uniform3fv(planeLoc.uCamPos, camEye);
        gl.uniform1f(planeLoc.uNight, isNight);
        gl.bindBuffer(gl.ARRAY_BUFFER, fallbackPlaneMesh.vb);
        gl.enableVertexAttribArray(planeLoc.aPos);
        gl.vertexAttribPointer(planeLoc.aPos, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, fallbackPlaneMesh.nb);
        gl.enableVertexAttribArray(planeLoc.aNorm);
        gl.vertexAttribPointer(planeLoc.aNorm, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, fallbackPlaneMesh.cb);
        gl.enableVertexAttribArray(planeLoc.aColor);
        gl.vertexAttribPointer(planeLoc.aColor, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, fallbackPlaneMesh.count);
        gl.disableVertexAttribArray(planeLoc.aPos);
        gl.disableVertexAttribArray(planeLoc.aNorm);
        gl.disableVertexAttribArray(planeLoc.aColor);
      }

      // ── PASS 4: 입체 구름층 + 쌍발 GE90 비행운 ──
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(spriteProg);
      gl.uniformMatrix4fv(spriteLoc.uViewProj, false, viewProj);
      gl.bindBuffer(gl.ARRAY_BUFFER, spriteVb);
      gl.enableVertexAttribArray(spriteLoc.aQuad);
      gl.vertexAttribPointer(spriteLoc.aQuad, 2, gl.FLOAT, false, 0, 0);

      var cloudShift = visualDriftTiles * TILE_WORLD_SIZE * 0.72;
      var cloudCol = isNight > 0.5 ? [0.42, 0.54, 0.72] : [0.97, 0.99, 1.0];
      for (var k = 0; k < clouds.length; k++) {
        var cl = clouds[k];
        var cz2 = ((cl.z + cloudShift + 26) % 52) - 26;
        var edgeFade = 1.0 - Math.max(0, (Math.hypot(cl.x, cz2) - 15.0) / 11.0);
        if (edgeFade <= 0.02) continue;
        drawBillboard(
          [cl.x, cl.y, cz2],
          camRight,
          camUp,
          cl.sx,
          cl.sy,
          [cloudCol[0], cloudCol[1], cloudCol[2], cl.alpha * edgeFade * (isNight > 0.5 ? 0.55 : 0.85)],
          0.0
        );
      }

      // Boeing 777 쌍발 GE90 엔진 비행운
      var enginesX = [-0.39, 0.39];
      for (var ei = 0; ei < 2; ei++) {
        for (var seg = 0; seg < 7; seg++) {
          var frac = seg / 7;
          drawBillboard(
            [enginesX[ei], hoverY - 0.10, enterZ + 0.16 + seg * 0.42],
            camRight,
            camUp,
            0.075 + frac * 0.16,
            (0.075 + frac * 0.16) * 0.8,
            [0.95, 0.98, 1.0, (1.0 - frac) * 0.24 * easeOut],
            0.0
          );
        }
      }

      gl.disableVertexAttribArray(spriteLoc.aQuad);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    return {
      start: function () {
        if (destroyed || active) return;
        active = true;
        lastFrameTime = 0;
        // 진입할 때마다 자연스러운 상승->수평 안정화 + 카메라 스윕 애니메이션 재생
        enterElapsed = 0;
        userInteracted = false;
        camYaw = 0.78;
        camPitch = 0.34;
        camDist = 9.4;
        targetYaw = 0.34;
        targetPitch = 0.66;
        targetDist = 6.8;
        resetToggleTopDown = false;
        if (st.modelUrl) maybeFetchModel(st.modelUrl);
        rafId = window.requestAnimationFrame(renderFrame);
      },
      stop: function () {
        active = false;
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      update: function (next) {
        if (!next) return;
        if (next.routeId && next.routeId !== lastRouteId) {
          lastRouteId = String(next.routeId);
          visualDriftTiles = 0;
          smoothInitialized = false;
        }
        st = {
          fromLat: Number(next.fromLat) || 0,
          fromLng: Number(next.fromLng) || 0,
          toLat: Number(next.toLat) || 0,
          toLng: Number(next.toLng) || 0,
          progress: Number(next.progress) || 0,
          flightSeconds: Math.max(60, Number(next.flightSeconds) || st.flightSeconds || 3600),
          running: Boolean(next.running),
          arrived: Boolean(next.arrived),
          mapStyle: next.mapStyle === 'dark' ? 'dark' : 'satellite',
          routeId: String(next.routeId || ''),
          modelUrl: typeof next.modelUrl === 'string' ? next.modelUrl : st.modelUrl
        };
        if (active && st.modelUrl) {
          maybeFetchModel(st.modelUrl);
        }
      },
      loadModelBuffer: function (buffer) {
        loadGlbArrayBuffer(buffer);
      },
      zoom: function (factor) {
        if (typeof factor !== 'number' || !isFinite(factor)) return;
        userInteracted = true;
        targetDist = Math.max(MIN_CAM_DIST, Math.min(MAX_CAM_DIST, targetDist * factor));
      },
      reset: function () {
        userInteracted = true;
        resetToggleTopDown = !resetToggleTopDown;
        if (resetToggleTopDown) {
          targetYaw = 0.0;
          targetPitch = 1.535;
          targetDist = 6.2;
        } else {
          targetYaw = 0.34;
          targetPitch = 0.66;
          targetDist = 6.8;
        }
      },
      setPreset: function (preset) {
        userInteracted = true;
        if (preset === 'topdown') {
          resetToggleTopDown = true;
          targetYaw = 0.0;
          targetPitch = 1.535;
          targetDist = 6.2;
        } else if (preset === 'horizon') {
          resetToggleTopDown = false;
          targetYaw = 0.24;
          targetPitch = 0.22;
          targetDist = 6.2;
        } else {
          resetToggleTopDown = false;
          targetYaw = 0.34;
          targetPitch = 0.66;
          targetDist = 6.8;
        }
      },
      destroy: function () {
        destroyed = true;
        active = false;
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (window.PointerEvent) {
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('pointercancel', onPointerUp);
        } else {
          canvas.removeEventListener('mousedown', onPointerDown);
          window.removeEventListener('mousemove', onPointerMove);
          window.removeEventListener('mouseup', onPointerUp);
        }
        canvas.removeEventListener('touchstart', onTouchStart);
        canvas.removeEventListener('touchmove', onTouchMove);
        canvas.removeEventListener('touchend', onTouchEnd);
        canvas.removeEventListener('wheel', onWheel);
        for (var k in tileCache) {
          if (tileCache[k] && tileCache[k].tex) gl.deleteTexture(tileCache[k].tex);
        }
        tileCache = {};
        tileOrder = [];
        if (fallbackTex) gl.deleteTexture(fallbackTex);
        if (glbModel && glbModel.parts) {
          for (var di = 0; di < glbModel.parts.length; di++) {
            gl.deleteBuffer(glbModel.parts[di].vb);
            gl.deleteBuffer(glbModel.parts[di].nb);
            gl.deleteBuffer(glbModel.parts[di].ib);
          }
          glbModel = null;
        }
      }
    };
  }
`;
}
