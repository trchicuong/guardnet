export interface SentinelEye3DController {
  canvas: HTMLCanvasElement;
  renderFrame: (nx: number, ny: number, timeSec: number) => void;
  destroy: () => void;
}

const VERTEX_SHADER_SRC = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `
precision highp float;

uniform vec2 uRes;
uniform vec2 uGaze;
uniform float uTime;

const float PI = 3.14159265;
const float R_OUT = 1.0;
const float R_EYE = 0.875;
const float R_APERTURE = 0.595;
const float R_BEZEL = 0.715;

float shieldSdf(vec2 s) {
  float ax = abs(s.x);
  float u = clamp((0.12 - s.y) / 1.04, 0.0, 1.0);
  float halfW = 0.76 * (1.0 - pow(u, 1.42));
  float topY = 0.86 - 0.24 * clamp(ax / 0.76, 0.0, 1.0);
  float dSide = (ax - halfW) * 0.85;
  float dTop = (s.y - topY) * 0.95;
  float dBot = -0.92 - s.y;
  return max(dSide, max(dTop, dBot));
}

vec3 shadeStudio(vec3 n, vec3 v, vec3 baseCol, float specPow, float specStrength, float rimStrength) {
  vec3 lKey = normalize(vec3(-0.52, 0.68, 0.85));
  vec3 lFill = normalize(vec3(0.70, -0.35, 0.52));
  vec3 lRim = normalize(vec3(0.76, 0.18, -0.62));

  float diffKey = max(dot(n, lKey), 0.0);
  float wrapKey = max(0.0, (dot(n, lKey) + 0.35) / 1.35);
  float diffFill = max(dot(n, lFill), 0.0);

  vec3 hKey = normalize(lKey + v);
  float specKey = pow(max(dot(n, hKey), 0.0), specPow) * specStrength;

  float fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  vec3 ambient = baseCol * 0.26;
  vec3 diffuse = baseCol * (0.76 * wrapKey + 0.14 * diffFill);
  vec3 rimCol = vec3(0.14, 0.86, 0.50) * fresnel * rimStrength;
  vec3 bounce = baseCol * (0.08 * max(-n.y, 0.0)) + vec3(0.03, 0.10, 0.12) * max(dot(n, lRim), 0.0);

  return ambient + diffuse + vec3(specKey * (0.55 + 0.45 * diffKey)) + rimCol + bounce;
}

vec4 traceEyeballAndSocket(
  vec3 ro,
  vec3 rd,
  vec3 Rh,
  vec3 Uh,
  vec3 Fh,
  vec3 Re,
  vec3 Ue,
  vec3 Fe,
  vec3 pOutL
) {
  vec3 roL = vec3(dot(ro, Rh), dot(ro, Uh), dot(ro, Fh));
  vec3 rdL = vec3(dot(rd, Rh), dot(rd, Uh), dot(rd, Fh));

  float aCyl = dot(rdL.xy, rdL.xy);
  float bCyl = dot(roL.xy, rdL.xy);
  float cCyl = dot(roL.xy, roL.xy) - R_APERTURE * R_APERTURE;
  float discCyl = bCyl * bCyl - aCyl * cCyl;
  float tCyl = 1e6;
  if (aCyl > 1e-6 && discCyl >= 0.0) {
    tCyl = (-bCyl + sqrt(discCyl)) / aCyl;
  }

  float bE = dot(ro, rd);
  float cE = dot(ro, ro) - R_EYE * R_EYE;
  float discE = bE * bE - cE;
  float tEye = 1e6;
  if (discE >= 0.0) {
    tEye = -bE - sqrt(discE);
  }

  vec3 v = -rd;
  vec3 lKey = normalize(vec3(-0.52, 0.68, 0.85));

  if (tEye < tCyl) {
    vec3 pEye = ro + tEye * rd;
    vec3 nEye = normalize(pEye);
    vec3 pEyeL = vec3(dot(pEye, Rh), dot(pEye, Uh), dot(pEye, Fh));
    float eyeRhoL = length(pEyeL.xy);

    // Real cavity occlusion cast by the overhanging outer lens bezel
    float wallClearance = max(0.0, R_APERTURE - eyeRhoL);
    float rimAo = mix(0.32, 1.0, smoothstep(0.0, 0.14, wallClearance));
    // Slight directional shadow from upper-left key light inside deep recess
    vec3 pOutHitL = pOutL;
    float recessShadow = mix(0.72, 1.0, smoothstep(-0.22, 0.32, dot(nEye, lKey)));

    vec3 en = vec3(dot(pEye, Re), dot(pEye, Ue), dot(pEye, Fe)) / R_EYE;
    float rIris = length(en.xy);
    float angIris = atan(en.y, en.x);

    vec3 eyeCol;
    float glossPow = 90.0;
    float glossStr = 0.55;

    if (en.z > 0.0 && rIris < 0.39) {
      // Concave iris surface normal modulation
      vec2 irisDir = rIris > 1e-4 ? en.xy / rIris : vec2(0.0);
      vec3 concavTangent = normalize(irisDir.x * Re + irisDir.y * Ue);
      float radialT = clamp((rIris - 0.185) / 0.205, 0.0, 1.0);

      // Base porcelain edge -> dark iris limbal ring -> bright emerald fibers -> dark pupil
      vec3 irisOuter = vec3(0.04, 0.20, 0.16);
      vec3 irisMid = vec3(0.09, 0.61, 0.28);
      vec3 irisInner = vec3(0.28, 0.86, 0.49);

      float fiberWave = sin(angIris * 36.0 + sin(angIris * 12.0) * 1.4) * 0.5 + 0.5;
      vec3 irisBase = mix(irisInner, irisMid, smoothstep(0.08, 0.65, radialT));
      irisBase = mix(irisBase, irisOuter, smoothstep(0.76, 1.0, radialT));
      irisBase += vec3(0.05, 0.16, 0.09) * fiberWave * (1.0 - smoothstep(0.72, 0.98, radialT));

      // Subtle rotating tactical HUD ring in iris
      float hudRingBand = 1.0 - smoothstep(0.008, 0.018, abs(rIris - 0.295));
      float hudSeg = smoothstep(-0.15, 0.25, sin(angIris * 6.0 + uTime * 0.55));
      irisBase = mix(irisBase, vec3(0.78, 0.98, 0.86), hudRingBand * hudSeg * 0.46);

      // Smooth limbal transition into sclera
      float irisBlend = 1.0 - smoothstep(0.365, 0.39, rIris);

      // Optical pupil + animated GuardNet shield SDF
      float pupilMask = 1.0 - smoothstep(0.172, 0.188, rIris);
      float pulse = 0.90 + 0.10 * sin(uTime * 2.2);
      vec3 pupilCol = vec3(0.025, 0.095, 0.115) * pulse;

      float dShield = shieldSdf(en.xy / 0.108);
      float shieldFill = 1.0 - smoothstep(-0.04, 0.03, dShield);
      float shieldBorder = (1.0 - smoothstep(0.02, 0.085, abs(dShield))) * (1.0 - step(0.06, dShield));
      vec3 shieldGrad = mix(vec3(0.09, 0.61, 0.28), vec3(0.24, 0.88, 0.48), clamp((en.y / 0.108 + 0.9) * 0.55, 0.0, 1.0));
      pupilCol = mix(pupilCol, shieldGrad, shieldFill);
      pupilCol = mix(pupilCol, vec3(0.86, 0.99, 0.91), shieldBorder * 0.92);

      // Concave optical tilt inside iris ring
      vec3 nConcave = normalize(nEye - concavTangent * (0.28 * (1.0 - pupilMask) * (1.0 - smoothstep(0.32, 0.39, rIris))));
      vec3 scleraLit = shadeStudio(nEye, v, vec3(0.92, 0.96, 0.96), 84.0, 0.42, 0.12);
      vec3 irisSurface = mix(irisBase, pupilCol, pupilMask);
      vec3 irisLit = shadeStudio(nConcave, v, irisSurface, 42.0, 0.18, 0.10);
      // Keep core GuardNet shield bright & crisp regardless of concave shadow
      irisLit = mix(irisLit, shieldGrad * 1.08, pupilMask * shieldFill * 0.62);
      irisLit = mix(irisLit, vec3(0.92, 1.0, 0.95), pupilMask * shieldBorder * 0.78);

      eyeCol = mix(scleraLit, irisLit, irisBlend);
      glossPow = 120.0;
      glossStr = 0.62;
    } else {
      eyeCol = shadeStudio(nEye, v, vec3(0.92, 0.96, 0.96), 84.0, 0.42, 0.12);
    }

    eyeCol *= rimAo * recessShadow;

    // Curved glass cornea specular highlights anchored strictly to fixed world studio lighting
    vec3 hGlass = normalize(lKey + v);
    float corneaMain = smoothstep(0.974, 0.996, dot(nEye, hGlass));
    float corneaGlow = pow(max(dot(nEye, hGlass), 0.0), glossPow) * glossStr;
    vec3 lFillPin = normalize(vec3(0.55, -0.45, 0.85));
    float corneaPin = smoothstep(0.993, 0.998, dot(nEye, normalize(lFillPin + v)));
    eyeCol += vec3(0.95, 1.0, 0.98) * (corneaMain * 0.36 + corneaGlow * 0.30 + corneaPin * 0.28);

    // Subtle rim sheen on inner curvature near aperture
    float innerRim = (1.0 - smoothstep(0.0, 0.04, wallClearance)) * 0.18;
    eyeCol = mix(eyeCol, vec3(0.02, 0.06, 0.08), innerRim + 0.0 * pOutHitL.z);

    return vec4(eyeCol, 1.0);
  }

  // Ray hits the cylindrical anodized inner socket wall between bezel and recessed eyeball
  vec3 pWall = ro + tCyl * rd;
  vec3 pWallL = vec3(dot(pWall, Rh), dot(pWall, Uh), dot(pWall, Fh));
  vec2 wallRad = normalize(pWallL.xy);
  vec3 nWall = normalize(-wallRad.x * Rh - wallRad.y * Uh + 0.24 * Fh);
  float depthRatio = clamp((pOutL.z - pWallL.z) / 0.28, 0.0, 1.0);
  vec3 wallBase = mix(vec3(0.07, 0.22, 0.26), vec3(0.015, 0.055, 0.07), depthRatio);
  vec3 wallLit = shadeStudio(nWall, v, wallBase, 56.0, 0.42, 0.20);
  return vec4(wallLit, 1.0);
}

void main() {
  float minDim = max(min(uRes.x, uRes.y), 1.0);
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / (0.5 * minDim);
  float px = 2.0 / minDim;

  vec3 ro = vec3(0.0, 0.0, 3.4);
  vec3 rd = normalize(vec3(uv * 1.14, -3.16));
  vec3 v = -rd;

  float mag = clamp(length(uGaze), 0.0, 1.0);
  vec2 dir2 = mag > 1e-4 ? uGaze / mag : vec2(0.0, 0.0);

  // Orthonormal basis for armored outer housing (30 deg max)
  float angH = mag * 0.52;
  vec3 Fh = normalize(vec3(dir2 * sin(angH), cos(angH)));
  vec3 Rh = normalize(cross(vec3(0.0, 1.0, 0.0), Fh));
  vec3 Uh = cross(Fh, Rh);

  // Orthonormal basis for inner eyeball (41 deg max for realistic parallax)
  float angE = mag * 0.72;
  vec3 Fe = normalize(vec3(dir2 * sin(angE), cos(angE)));
  vec3 Re = normalize(cross(vec3(0.0, 1.0, 0.0), Fe));
  vec3 Ue = cross(Fe, Re);

  // Outer emerald dashed subtle orbital halo ring
  float rUv = length(uv);
  float ringHalo = 1.0 - smoothstep(0.002, 0.002 + px * 1.5, abs(rUv - 0.935));
  float haloDash = smoothstep(-0.2, 0.3, sin(atan(uv.y, uv.x) * 28.0 - uTime * 0.45));
  vec3 haloCol = vec3(0.133, 0.773, 0.369);
  float haloAlpha = ringHalo * haloDash * 0.24;

  // Closest approach to origin for outer unit sphere R = 1.0
  float bOut = dot(ro, rd);
  float dClosest = sqrt(max(0.0, dot(ro, ro) - bOut * bOut));
  float aaEdge = px * 1.45;
  float sphereAlpha = 1.0 - smoothstep(R_OUT - aaEdge, R_OUT + aaEdge, dClosest);

  if (sphereAlpha <= 0.001) {
    gl_FragColor = vec4(haloCol * haloAlpha, haloAlpha);
    return;
  }

  float discOut = max(0.0, R_OUT * R_OUT - dClosest * dClosest);
  float tOut = -bOut - sqrt(discOut);
  vec3 pOut = ro + tOut * rd;
  vec3 nOut = normalize(pOut);

  vec3 q = vec3(dot(pOut, Rh), dot(pOut, Uh), dot(pOut, Fh));
  float rho = length(q.xy);
  float aaRho = px * 1.35 / max(q.z, 0.22);

  // Inner aperture cavity & eyeball
  vec3 housingCol;
  if (q.z > 0.0 && rho < R_BEZEL + aaRho) {
    // Sculpted chamfered bezel between R_APERTURE and R_BEZEL
    vec2 rDir2 = rho > 1e-4 ? q.xy / rho : vec2(0.0);
    vec3 rDirW = normalize(rDir2.x * Rh + rDir2.y * Uh);
    float bezelT = clamp((rho - R_APERTURE) / (R_BEZEL - R_APERTURE), 0.0, 1.0);
    float bevelTilt = sin((bezelT - 0.48) * PI) * 0.42;
    vec3 nBezel = normalize(nOut + rDirW * bevelTilt);

    vec3 bezelMetal = mix(vec3(0.08, 0.23, 0.27), vec3(0.24, 0.48, 0.52), smoothstep(0.15, 0.62, bezelT));
    bezelMetal = mix(bezelMetal, vec3(0.04, 0.13, 0.16), smoothstep(0.75, 1.0, bezelT));
    vec3 bezelLit = shadeStudio(nBezel, v, bezelMetal, 74.0, 0.65, 0.32);

    // Subtle crisp metallic edge glint along outer & inner bezel lips
    float lipHighlight = 1.0 - smoothstep(0.0, 0.025, abs(rho - R_BEZEL));
    bezelLit += vec3(0.28, 0.46, 0.50) * lipHighlight * 0.35;

    if (rho < R_APERTURE + aaRho) {
      vec4 cavity = traceEyeballAndSocket(ro, rd, Rh, Uh, Fh, Re, Ue, Fe, q);
      float cavMix = 1.0 - smoothstep(R_APERTURE - aaRho, R_APERTURE + aaRho, rho);
      housingCol = mix(bezelLit, cavity.rgb, cavMix);
    } else {
      housingCol = bezelLit;
    }

    if (rho > R_BEZEL - aaRho) {
      // Blend smoothly from bezel to emerald armor shell
      float shellMix = smoothstep(R_BEZEL - aaRho, R_BEZEL + aaRho, rho);
      // Compute outer emerald housing + carbon-teal visor armor caps
      float visorEdge = 0.57 - 0.14 * q.x * q.x;
      float seamDist = abs(q.y) - visorEdge;
      float isArmor = smoothstep(-0.015, 0.015, seamDist) * step(-0.5, q.z);
      float groove = 1.0 - smoothstep(0.0, 0.022, abs(seamDist));

      vec3 emeraldBody = vec3(0.086, 0.608, 0.282);
      vec3 armorPlate = vec3(0.06, 0.19, 0.23);
      vec3 shellBase = mix(emeraldBody, armorPlate, isArmor);
      shellBase *= mix(1.0, 0.45, groove * step(-0.4, q.z));

      vec3 shellLit = shadeStudio(nOut, v, shellBase, 48.0, 0.48, 0.58);
      housingCol = mix(housingCol, shellLit, shellMix);
    }
  } else {
    // Full 3D armored sphere exterior (emerald core + curved top/bottom visor armor plates)
    float visorEdge = 0.57 - 0.14 * q.x * q.x;
    float seamDist = abs(q.y) - visorEdge;
    float visorCapMask = smoothstep(-0.018, 0.018, seamDist) * smoothstep(-0.35, 0.15, q.z);
    float seamGroove = (1.0 - smoothstep(0.0, 0.024, abs(seamDist))) * smoothstep(-0.35, 0.15, q.z);

    // Sculpt seam normal slightly along housing-local Y for realistic machined panel line
    float signY = q.y >= 0.0 ? 1.0 : -1.0;
    vec3 nShell = normalize(nOut + Uh * (signY * seamGroove * 0.26));

    vec3 emeraldBody = vec3(0.086, 0.608, 0.282);
    vec3 armorPlate = vec3(0.055, 0.185, 0.225);
    vec3 shellBase = mix(emeraldBody, armorPlate, visorCapMask);
    shellBase *= mix(1.0, 0.44, seamGroove);

    vec3 shellLit = shadeStudio(nShell, v, shellBase, 48.0, 0.50, 0.60);

    // Subtle highlight arc along the top visor armor bevel
    float topVisorGlint = smoothstep(0.002, 0.016, seamDist) * (1.0 - smoothstep(0.016, 0.055, seamDist)) * smoothstep(0.0, 0.25, q.y) * smoothstep(0.05, 0.45, q.z);
    shellLit += vec3(0.45, 0.72, 0.76) * topVisorGlint * 0.30;

    // Subtle dashed HUD ring rotating smoothly on front emerald collar
    if (q.z > 0.2) {
      float collarRing = 1.0 - smoothstep(0.003, 0.0085, abs(rho - 0.79));
      float collarDash = smoothstep(-0.1, 0.25, sin(atan(q.y, q.x) * 20.0 - uTime * 0.28));
      shellLit = mix(shellLit, vec3(0.86, 0.98, 0.92), collarRing * collarDash * 0.20 * smoothstep(-0.02, 0.02, -seamDist));
    }

    housingCol = shellLit;
  }

  vec3 finalRgb = mix(haloCol, housingCol, sphereAlpha);
  float finalAlpha = clamp(max(sphereAlpha, haloAlpha), 0.0, 1.0);
  gl_FragColor = vec4(finalRgb * finalAlpha, finalAlpha);
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function initWebGL(
  canvas: HTMLCanvasElement,
): {
  render: (nx: number, ny: number, timeSec: number, width: number, height: number) => void;
  dispose: () => void;
} | null {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  const vbo = gl.createBuffer();
  if (!vbo) {
    gl.deleteProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

  const aPos = gl.getAttribLocation(prog, 'aPos');
  const uRes = gl.getUniformLocation(prog, 'uRes');
  const uGaze = gl.getUniformLocation(prog, 'uGaze');
  const uTime = gl.getUniformLocation(prog, 'uTime');

  gl.useProgram(prog);
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  return {
    render(nx: number, ny: number, timeSec: number, width: number, height: number) {
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      if (uRes) gl.uniform2f(uRes, width, height);
      if (uGaze) gl.uniform2f(uGaze, nx, -ny);
      if (uTime) gl.uniform1f(uTime, timeSec);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      gl.deleteBuffer(vbo);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    },
  };
}

/**
 * Software Canvas 2D fallback using single-pass true 3D spherical projection
 * when WebGL is disabled or unavailable.
 */
function renderCanvas2DFallback(
  ctx: CanvasRenderingContext2D,
  nx: number,
  ny: number,
  timeSec: number,
  width: number,
  height: number,
): void {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const rOrb = Math.min(width, height) * 0.425;

  ctx.clearRect(0, 0, width, height);

  // Subtle dashed orbit halo
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(timeSec * 0.08);
  ctx.beginPath();
  ctx.arc(0, 0, rOrb * 1.09, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(34, 197, 94, 0.24)';
  ctx.lineWidth = Math.max(1, width * 0.005);
  ctx.setLineDash([rOrb * 0.06, rOrb * 0.065]);
  ctx.stroke();
  ctx.restore();

  // Main emerald sphere with fixed studio key light (upper-left)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rOrb, 0, Math.PI * 2);
  const shellGrad = ctx.createRadialGradient(
    cx - rOrb * 0.34,
    cy - rOrb * 0.38,
    rOrb * 0.06,
    cx,
    cy,
    rOrb,
  );
  shellGrad.addColorStop(0, '#44d67f');
  shellGrad.addColorStop(0.38, '#169b48');
  shellGrad.addColorStop(0.78, '#0b4b37');
  shellGrad.addColorStop(1, '#041a1d');
  ctx.fillStyle = shellGrad;
  ctx.fill();
  ctx.clip();

  // Single-pass 3D projection parameters for housing + eyeball
  const mag = Math.min(1, Math.hypot(nx, ny));
  const ang = Math.atan2(ny, nx);
  const housingAngle = mag * 0.5;
  const cosH = Math.cos(housingAngle);
  const sinH = Math.sin(housingAngle);

  // Curved top & bottom visor plates warped naturally with vertical sphere pitch
  const pitchShift = ny * rOrb * 0.24;
  ctx.fillStyle = 'rgba(13, 42, 49, 0.92)';
  ctx.beginPath();
  ctx.moveTo(cx - rOrb * 1.1, cy - rOrb * 1.1);
  ctx.lineTo(cx + rOrb * 1.1, cy - rOrb * 1.1);
  ctx.lineTo(cx + rOrb * 1.1, cy - rOrb * 0.56 + pitchShift);
  ctx.quadraticCurveTo(cx, cy - rOrb * 0.8 + pitchShift, cx - rOrb * 1.1, cy - rOrb * 0.56 + pitchShift);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx - rOrb * 1.1, cy + rOrb * 1.1);
  ctx.lineTo(cx + rOrb * 1.1, cy + rOrb * 1.1);
  ctx.lineTo(cx + rOrb * 1.1, cy + rOrb * 0.56 + pitchShift);
  ctx.quadraticCurveTo(cx, cy + rOrb * 0.8 + pitchShift, cx - rOrb * 1.1, cy + rOrb * 0.56 + pitchShift);
  ctx.closePath();
  ctx.fill();

  // Machined bezel projected at housing sphere surface
  const hx = Math.cos(ang) * sinH * rOrb * 0.72;
  const hy = Math.sin(ang) * sinH * rOrb * 0.72;

  ctx.save();
  ctx.translate(cx + hx, cy + hy);
  ctx.rotate(ang);
  ctx.scale(cosH, 1);
  ctx.rotate(-ang);

  const rBezel = rOrb * 0.72;
  const rAp = rOrb * 0.6;
  const bezelGrad = ctx.createLinearGradient(-rBezel, -rBezel, rBezel, rBezel);
  bezelGrad.addColorStop(0, '#447982');
  bezelGrad.addColorStop(0.55, '#123640');
  bezelGrad.addColorStop(1, '#06181d');
  ctx.beginPath();
  ctx.arc(0, 0, rBezel, 0, Math.PI * 2);
  ctx.fillStyle = bezelGrad;
  ctx.fill();

  // Deep recessed socket aperture
  ctx.beginPath();
  ctx.arc(0, 0, rAp, 0, Math.PI * 2);
  ctx.fillStyle = '#041216';
  ctx.fill();
  ctx.clip();

  // Sclera sphere shifted smoothly to show inner socket recess on far edge
  const scleraOffset = rOrb * 0.08;
  const sx = -hx * (scleraOffset / (rOrb * 0.72));
  const sy = -hy * (scleraOffset / (rOrb * 0.72));
  const rSclera = rAp * 1.04;
  const scleraGrad = ctx.createRadialGradient(
    sx - rSclera * 0.25,
    sy - rSclera * 0.28,
    rSclera * 0.05,
    sx,
    sy,
    rSclera,
  );
  scleraGrad.addColorStop(0, '#ffffff');
  scleraGrad.addColorStop(0.62, '#e2eceb');
  scleraGrad.addColorStop(1, '#6f898b');
  ctx.beginPath();
  ctx.arc(sx, sy, rSclera, 0, Math.PI * 2);
  ctx.fillStyle = scleraGrad;
  ctx.fill();

  // Iris & shield on inner sphere
  const eyeRelAngle = mag * 0.22;
  const cosE = Math.cos(eyeRelAngle);
  const ix = Math.cos(ang) * Math.sin(eyeRelAngle) * rSclera * 0.55;
  const iy = Math.sin(ang) * Math.sin(eyeRelAngle) * rSclera * 0.55;

  ctx.save();
  ctx.translate(ix, iy);
  ctx.rotate(ang);
  ctx.scale(cosE, 1);
  ctx.rotate(-ang);

  const rIris = rOrb * 0.34;
  const irisGrad = ctx.createRadialGradient(0, 0, rIris * 0.15, 0, 0, rIris);
  irisGrad.addColorStop(0, '#4ade80');
  irisGrad.addColorStop(0.55, '#169b48');
  irisGrad.addColorStop(1, '#083128');
  ctx.beginPath();
  ctx.arc(0, 0, rIris, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, rOrb * 0.02);
  ctx.strokeStyle = '#082721';
  ctx.stroke();

  // Pupil + GuardNet shield
  const rPupil = rOrb * 0.175;
  ctx.beginPath();
  ctx.arc(0, 0, rPupil, 0, Math.PI * 2);
  ctx.fillStyle = '#061a20';
  ctx.fill();

  const sc = rPupil * 0.62;
  ctx.beginPath();
  ctx.moveTo(0, -sc);
  ctx.lineTo(sc * 0.78, -sc * 0.66);
  ctx.lineTo(sc * 0.78, sc * 0.08);
  ctx.quadraticCurveTo(sc * 0.72, sc * 0.76, 0, sc * 1.02);
  ctx.quadraticCurveTo(-sc * 0.72, sc * 0.76, -sc * 0.78, sc * 0.08);
  ctx.lineTo(-sc * 0.78, -sc * 0.66);
  ctx.closePath();
  ctx.fillStyle = '#22c55e';
  ctx.fill();
  ctx.lineWidth = Math.max(1, rOrb * 0.012);
  ctx.strokeStyle = '#dcfce7';
  ctx.stroke();
  ctx.restore();

  // Inner concave AO shadow
  const aoGrad = ctx.createRadialGradient(0, 0, rAp * 0.78, 0, 0, rAp);
  aoGrad.addColorStop(0, 'rgba(3, 14, 18, 0)');
  aoGrad.addColorStop(1, 'rgba(3, 14, 18, 0.56)');
  ctx.fillStyle = aoGrad;
  ctx.fillRect(-rAp, -rAp, rAp * 2, rAp * 2);
  ctx.restore();

  // Fixed cornea glass specular highlight (upper-left)
  ctx.save();
  ctx.translate(cx - rOrb * 0.18, cy - rOrb * 0.22);
  ctx.rotate(-0.46);
  ctx.beginPath();
  ctx.ellipse(0, 0, rOrb * 0.13, rOrb * 0.06, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

export function createSentinelEye3D(): SentinelEye3DController {
  const canvas = document.createElement('canvas');
  canvas.className = 'block h-full w-full drop-shadow-[0_22px_36px_rgba(0,0,0,0.45)]';
  canvas.setAttribute('aria-hidden', 'true');

  let backingWidth = 484;
  let backingHeight = 484;
  canvas.width = backingWidth;
  canvas.height = backingHeight;

  const webgl = initWebGL(canvas);
  const ctx2d = webgl ? null : canvas.getContext('2d');

  const syncSize = () => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nextW = Math.max(64, Math.round(rect.width * dpr));
    const nextH = Math.max(64, Math.round(rect.height * dpr));
    if (nextW !== backingWidth || nextH !== backingHeight) {
      backingWidth = nextW;
      backingHeight = nextH;
      canvas.width = nextW;
      canvas.height = nextH;
    }
  };

  let observer: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => {
      syncSize();
    });
    observer.observe(canvas);
  }

  return {
    canvas,
    renderFrame(nx: number, ny: number, timeSec: number) {
      syncSize();
      const clampedNx = Math.max(-1, Math.min(1, nx));
      const clampedNy = Math.max(-1, Math.min(1, ny));
      if (webgl) {
        webgl.render(clampedNx, clampedNy, timeSec, backingWidth, backingHeight);
      } else if (ctx2d) {
        renderCanvas2DFallback(ctx2d, clampedNx, clampedNy, timeSec, backingWidth, backingHeight);
      }
    },
    destroy() {
      observer?.disconnect();
      observer = null;
      webgl?.dispose();
    },
  };
}
