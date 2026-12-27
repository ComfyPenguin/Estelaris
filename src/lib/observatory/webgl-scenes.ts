import {
  PAN_RAMP_FRACTION,
  PAN_RAMP_PROGRESS,
  computePanEnvelope,
} from "@/lib/observatory/pan-curve";

export type SceneQuality = "high" | "mobile";
export type WebglSceneKind = "earth" | "planetaria" | "black-hole";

/**
 * Clamps the hardware max texture anisotropy into `[1, 8]` for crisp oblique sampling
 * on planetary rings and grazing horizon silhouettes.
 */
export function getEffectiveAnisotropy(maxAnisotropy: number): number {
  if (!Number.isFinite(maxAnisotropy) || maxAnisotropy < 1) {
    return 1;
  }
  return Math.min(8, Math.floor(maxAnisotropy));
}

// Gargantua shades the full drawing buffer. Cap that pass at the lab's
// pixel budget while retaining native detail on the Earth and Saturn meshes.
export function getStagePixelRatio(
  width: number,
  height: number,
  deviceRatio: number,
  quality: SceneQuality,
  deepSky: boolean,
): number {
  if (deepSky) return Math.min(deviceRatio, 2, Math.sqrt(2_100_000 / (width * height)));
  return Math.min(deviceRatio, quality === "mobile" ? 1.5 : 2);
}

// Limit ambient motion to 30 fps. A slow GPU gets fewer pixels to shade.
// Interaction, pause and scene changes reset the budget to full detail.
export function createSceneFrameBudget() {
  const interval = 1000 / 30;
  let scale = 1;
  let scheduled = 0;
  let started = 0;
  let count = 0;
  let lastSample = 0;

  return {
    reset() {
      scale = 1;
      scheduled = started = count = lastSample = 0;
    },
    sample(now: number, minimumScale = 0.5): number | null {
      // Ignore long pauses (such as returning from a hidden browser tab) so
      // a single multi-second gap does not tank Saturn's dynamic render scale.
      if (lastSample > 0 && now - lastSample > 1000) {
        started = scheduled = now;
        count = 0;
      }
      lastSample = now;
      if (!count) started = scheduled = now;
      const elapsed = now - started;
      if (count >= 24 || elapsed >= 500) {
        const frameMs = elapsed / count;
        if (frameMs > 42) scale = Math.max(minimumScale, scale * Math.sqrt(interval / frameMs));
        if (frameMs < 26) scale = Math.min(1, scale + 0.05);
        started = now;
        count = 0;
      }
      count++;
      if (now + 0.5 < scheduled) return null;
      scheduled = (now - scheduled >= interval ? now : scheduled) + interval;
      return scale;
    },
  };
}

export interface IntroJourneyState {
  readonly earthAlpha: number;
  readonly earthDist: number;
  readonly earthPanY: number;
  readonly earthPitch: number;
  readonly earthYaw: number;
  readonly earthZOffset: number;
  readonly earthRevealFactor: number;
  readonly fovRad: number;
  readonly saturnAlpha: number;
  readonly saturnArrival: number;
}

export interface ScrollJourneyState {
  readonly panProgress: number;
  readonly panSpeed: number;
  readonly saturnAlpha: number;
  readonly saturnPanFactor: number;
  readonly saturnZOffset: number;
  readonly blackHoleAlpha: number;
  readonly blackHolePanFactor: number;
  readonly blackHoleZOffset: number;
  readonly sunAlpha: number;
  readonly sunPanFactor: number;
  readonly cameraDepthMix: number;
  readonly fovRad: number;
}

export interface ScrollPanPositions {
  readonly saturnPos: Vec3Tuple;
  readonly blackHolePos: Vec3Tuple;
  readonly sunPos: Vec3Tuple;
}

export type Vec3Tuple = readonly [number, number, number];

export interface ResponsiveStageLayout {
  readonly isMobile: boolean;
  readonly earthPos: Vec3Tuple;
  readonly earthRevealPos: Vec3Tuple;
  readonly earthStartDist: number;
  readonly earthPullDist: number;
  readonly earthScale: number;
  readonly saturnPos: Vec3Tuple;
  readonly saturnDist: number;
  readonly saturnScale: number;
  readonly blackHolePos: Vec3Tuple;
  readonly blackHoleDist: number;
  readonly blackHoleScale: number;
  readonly sunPos: Vec3Tuple;
}

export interface ScenePreloadContext {
  readonly introProgress: number;
  readonly scrollProgress: number;
  readonly blackHoleRequested: boolean;
}

export interface AmbientMotionDelta {
  readonly earthSpin: number;
  readonly saturnSpin: number;
  readonly blackHoleSpin: number;
  readonly cloudSeconds: number;
  readonly diskSeconds: number;
}

export function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

const STAGE_FOV_RAD = 0.768;
const STAGE_TAN_HALF_FOV = Math.tan(STAGE_FOV_RAD / 2);

export const EARTH_BASE_EULER: Vec3Tuple = [0.16, 0.45, 0.1];
export const EARTH_Y_ROTATION = Math.PI + 2 * Math.asin(0.020334109663963318);
export const EARTH_SUMMER_DECLINATION_DEG = 23.44;
export const EARTH_SUMMER_SUBSOLAR_LON_DEG = -74;

function rotateVectorX(v: Vec3Tuple, angleRad: number): Vec3Tuple {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
}

function rotateVectorY(v: Vec3Tuple, angleRad: number): Vec3Tuple {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
}

function rotateVectorZ(v: Vec3Tuple, angleRad: number): Vec3Tuple {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
}

function applyEulerXYZ(v: Vec3Tuple, euler: Vec3Tuple): Vec3Tuple {
  // Matches Three.js default Euler "XYZ" intrinsic order: R = Rx * Ry * Rz
  return rotateVectorX(rotateVectorY(rotateVectorZ(v, euler[2]), euler[1]), euler[0]);
}

function normalizeVec3(v: Vec3Tuple): Vec3Tuple {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function earthLatLonToWorldDirection(latDeg: number, lonDeg: number): Vec3Tuple {
  const latRad = (latDeg * Math.PI) / 180;
  const u = 0.5 + lonDeg / 360;
  const phi = u * 2 * Math.PI;
  const theta = Math.PI / 2 - latRad;
  // Matches Three.js SphereGeometry equirectangular UV-to-local mapping.
  const local: Vec3Tuple = [
    -Math.cos(phi) * Math.sin(theta),
    Math.cos(theta),
    Math.sin(phi) * Math.sin(theta),
  ];
  return normalizeVec3(applyEulerXYZ(rotateVectorY(local, EARTH_Y_ROTATION), EARTH_BASE_EULER));
}

export const EARTH_NORTH_POLE_WORLD: Vec3Tuple = normalizeVec3(
  applyEulerXYZ([0, 1, 0], EARTH_BASE_EULER),
);
export const EARTH_SUMMER_SUN_DIRECTION: Vec3Tuple = earthLatLonToWorldDirection(
  EARTH_SUMMER_DECLINATION_DEG,
  EARTH_SUMMER_SUBSOLAR_LON_DEG,
);

/**
 * Computes responsive off-center world placements and camera distances for desktop and mobile,
 * with close orbits for Earth, Saturn, and the left-anchored Gargantua accretion disk.
 */
export function computeResponsiveStageLayout(aspect: number): ResponsiveStageLayout {
  const safeAspect = Math.max(0.42, Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9);
  const isMobile = safeAspect < 1.0;

  // Frame the globe by its upper tangent, with its centre below the viewport.
  const narrowT = clamp01((safeAspect - 0.42) / (1.0 - 0.42));
  const earthStartDist = isMobile ? lerp(7.6, 6.7, narrowT) : Math.max(5.15, 6.7 / safeAspect);
  const horizonSlope = STAGE_TAN_HALF_FOV * (isMobile ? lerp(0.18, 0.7, narrowT) : 0.7);
  const earthXMultiplier = isMobile ? lerp(0.45, 0.6, narrowT) : 0.6;
  const normalLength = Math.hypot(1, horizonSlope);
  const earthRadius = 3.2;
  const tangentDepth = earthStartDist - (earthRadius * horizonSlope) / normalLength;
  const earthPos: Vec3Tuple = [
    tangentDepth * STAGE_TAN_HALF_FOV * safeAspect * earthXMultiplier,
    earthStartDist * horizonSlope - earthRadius * normalLength,
    0,
  ];
  const sunZ = isMobile ? -56 : -40;
  const sunHalfHeight = (earthStartDist - sunZ) * STAGE_TAN_HALF_FOV;
  const sunPos: Vec3Tuple = [-0.75 * safeAspect * sunHalfHeight, 0.59 * sunHalfHeight, sunZ];

  const saturnDist = isMobile ? 6.25 : 4.85;
  const saturnHalfHeight = saturnDist * STAGE_TAN_HALF_FOV;
  const saturnPos: Vec3Tuple = [
    saturnHalfHeight * safeAspect * (isMobile ? 0.62 : 0.67),
    -saturnHalfHeight * (isMobile ? 0.76 : 0.56),
    0,
  ];

  const blackHoleDist = isMobile ? 3.05 : 1.9;
  // Project the lab's framing into world space so the camera, picking and
  // shader all track the same point during the journey to deep sky.
  const landscape = clamp01((safeAspect - 0.6) / 0.85);
  const x = 0.37 - 0.08 * landscape;
  const y = 0.57 - 0.035 * landscape;
  const blackHoleHeight = 2 * blackHoleDist * STAGE_TAN_HALF_FOV;
  const blackHolePos: Vec3Tuple = [
    blackHoleHeight * safeAspect * (x - 0.5),
    blackHoleHeight * (y - 0.5),
    0,
  ];
  const blackHoleScale = blackHoleHeight * Math.min(0.19 * safeAspect, 0.171);

  if (isMobile) {
    const saturnScale = 0.94;

    return {
      isMobile: true,
      earthPos,
      earthRevealPos: [lerp(0.75, 1.85, narrowT), lerp(-1.65, -0.35, narrowT), 0],
      earthStartDist,
      earthPullDist: lerp(12.2, 10.6, narrowT),
      earthScale: 1,
      saturnPos,
      saturnDist,
      saturnScale,
      blackHolePos,
      blackHoleDist,
      blackHoleScale,
      sunPos,
    };
  }

  return {
    isMobile: false,
    earthPos,
    earthRevealPos: [1.85, -0.35, 0],
    earthStartDist,
    earthPullDist: 10.6,
    earthScale: 1.0,
    saturnPos,
    saturnDist,
    saturnScale: 1.0,
    blackHolePos,
    blackHoleDist,
    blackHoleScale,
    sunPos,
  };
}

/** Sweeps Saturn from beyond the camera's right shoulder into its close orbit. */
export function computeSaturnArrivalPosition(
  layout: ResponsiveStageLayout,
  cameraZ: number,
  arrival: number,
): Vec3Tuple {
  const [x, y, z] = layout.saturnPos;
  const ringRadius = 4.55 * layout.saturnScale;
  const remaining = 1 - arrival;
  return [
    x + 1.65 * ringRadius * remaining,
    y - 0.65 * ringRadius * remaining,
    lerp(cameraZ + 1.25 * ringRadius, z, arrival),
  ];
}

export const EARTH_REVEAL_END = 0.46;

/**
 * Moves from a close Earth orbit to Saturn while keeping the camera's field of view fixed.
 */
export function computeIntroJourneyState(
  rawProgress: number,
  reducedMotion = false,
): IntroJourneyState {
  const t = clamp01(rawProgress);

  if (reducedMotion) {
    return {
      earthAlpha: 1 - smoothstep(0, 0.48, t),
      earthDist: 4.95,
      earthPanY: 0,
      earthPitch: 0,
      earthYaw: 0,
      earthZOffset: 0,
      earthRevealFactor: 0,
      fovRad: STAGE_FOV_RAD,
      saturnAlpha: smoothstep(0.52, 1, t),
      saturnArrival: 1,
    };
  }

  // Continuous accelerating pull-away from low Earth orbit with zero initial dwell or mid-flight stall.
  const earthRevealFactor = smoothstep(0, EARTH_REVEAL_END, t);
  const launch = Math.pow(clamp01(t / 0.56), 2.2);
  const earthZOffset = launch === 0 ? 0 : -38.0 * launch;
  const earthAlpha = 1 - smoothstep(0.36, 0.54, t);

  // Saturn is fully opaque by the time its rings enter the frame from the right.
  const saturnAlpha = smoothstep(0.54, 0.61, t);
  const saturnArrival = 1 - Math.pow(1 - clamp01((t - 0.62) / 0.38), 3);

  return {
    earthAlpha,
    earthDist: lerp(4.95, 10.6, earthRevealFactor),
    earthPanY: 0,
    earthPitch: 0,
    earthYaw: 0,
    earthZOffset,
    earthRevealFactor,
    fovRad: STAGE_FOV_RAD,
    saturnAlpha,
    saturnArrival,
  };
}

/**
 * Computes C1-continuous camera Z depth from Earth launch into Saturn orbit, aligned with `EARTH_REVEAL_END`.
 */
export function computeIntroCameraZ(
  layout: ResponsiveStageLayout,
  introProgress: number,
  journey: Pick<IntroJourneyState, "earthRevealFactor">,
  reducedMotion = false,
): number {
  const t = clamp01(introProgress);
  if (reducedMotion) {
    return t < 0.5 ? layout.earthStartDist : layout.saturnDist;
  }
  if (t < EARTH_REVEAL_END) {
    return lerp(layout.earthStartDist, layout.earthPullDist, journey.earthRevealFactor);
  }
  return lerp(layout.earthPullDist, layout.saturnDist, smoothstep(EARTH_REVEAL_END, 0.92, t));
}

/** Keeps the Sun's appearance continuous across the handoff from Earth to Saturn. */
export function computeSolarAppearance(introProgress: number, visibility: number) {
  const approach = smoothstep(0.08, 0.92, introProgress);
  return {
    opacity: visibility * lerp(1, 0.76, approach),
    lensLook: 1 - approach,
    ghostOpacity: visibility * (1 - smoothstep(0.05, 0.44, introProgress)),
  };
}

/**
 * Computes the bidirectional lateral camera pan between Planetario (Saturn, `0`)
 * and Cielo profundo (Black Hole, `1`) across the starfield.
 */
export function computeScrollJourneyState(
  rawProgress: number,
  reducedMotion = false,
): ScrollJourneyState {
  const t = clamp01(rawProgress);

  if (reducedMotion) {
    return {
      panProgress: 0,
      panSpeed: 0,
      saturnAlpha: 1 - smoothstep(0.16, 0.46, t),
      saturnPanFactor: 0,
      saturnZOffset: 0,
      blackHoleAlpha: smoothstep(0.54, 0.84, t),
      blackHolePanFactor: 0,
      blackHoleZOffset: 0,
      sunAlpha: 1 - smoothstep(0.16, 0.46, t),
      sunPanFactor: 0,
      cameraDepthMix: smoothstep(0.46, 0.54, t),
      fovRad: STAGE_FOV_RAD,
    };
  }

  const { panProgress, panSpeed } = computePanEnvelope(t, false);
  const saturnPanFactor = clamp01(panProgress / PAN_RAMP_PROGRESS);
  const saturnAlpha = 1 - smoothstep(PAN_RAMP_FRACTION, PAN_RAMP_FRACTION + 0.03, t);
  const blackHolePanFactor = clamp01((1 - panProgress) / PAN_RAMP_PROGRESS);
  const blackHoleAlpha = smoothstep(1 - PAN_RAMP_FRACTION - 0.03, 1 - PAN_RAMP_FRACTION, t);
  const sunPanFactor = saturnPanFactor;
  const sunAlpha = 1 - smoothstep(0.15, 0.34, t);
  const cameraDepthMix = smoothstep(0.44, 0.56, t);

  return {
    panProgress,
    panSpeed,
    saturnAlpha,
    saturnPanFactor,
    saturnZOffset: 0,
    blackHoleAlpha,
    blackHolePanFactor,
    blackHoleZOffset: 0,
    sunAlpha,
    sunPanFactor,
    cameraDepthMix,
    fovRad: STAGE_FOV_RAD,
  };
}

/**
 * Computes lateral world positions for Saturn, the Black Hole, and the distant Sun during
 * a horizontal pan transition so bodies exit past the left edge and enter cleanly from the right.
 */
export function computeScrollPanPositions(
  layout: ResponsiveStageLayout,
  aspect: number,
  scroll: ScrollJourneyState,
): ScrollPanPositions {
  const safeAspect = Math.max(0.42, Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9);

  // Clear rings past the left edge.
  const saturnOrbitRadius = 7.8 * layout.saturnScale;
  const saturnMaxDepth = layout.saturnDist + saturnOrbitRadius * 0.65;
  const saturnMaxHalfWidth = saturnMaxDepth * STAGE_TAN_HALF_FOV * safeAspect;
  const saturnOffscreenLeftX = -(saturnMaxHalfWidth + saturnOrbitRadius * 1.04);

  // Keep the entire disk off screen until arrival, including the faint outer gas.
  const bhHalfWidth = layout.blackHoleDist * STAGE_TAN_HALF_FOV * safeAspect;
  const bhClearanceRadius = 8.6 * layout.blackHoleScale;
  const blackHoleOffscreenRightX = bhHalfWidth + bhClearanceRadius;

  const sunDepthFromSaturn = layout.saturnDist - layout.sunPos[2];
  const sunHalfWidth = sunDepthFromSaturn * STAGE_TAN_HALF_FOV * safeAspect;
  const sunOffscreenLeftX = layout.sunPos[0] - 1.9 * sunHalfWidth;

  return {
    saturnPos: [
      lerp(layout.saturnPos[0], saturnOffscreenLeftX, scroll.saturnPanFactor),
      layout.saturnPos[1],
      layout.saturnPos[2] + scroll.saturnZOffset,
    ],
    blackHolePos: [
      lerp(layout.blackHolePos[0], blackHoleOffscreenRightX, scroll.blackHolePanFactor),
      layout.blackHolePos[1],
      layout.blackHolePos[2] + scroll.blackHoleZOffset,
    ],
    sunPos: [
      lerp(layout.sunPos[0], sunOffscreenLeftX, scroll.sunPanFactor),
      layout.sunPos[1],
      layout.sunPos[2],
    ],
  };
}

/**
 * Locks Earth's illumination to the Northern Hemisphere summer solstice (`+23.44°` declination)
 * independently of viewport width, while preserving Saturn's exact planet-to-Sun lighting.
 */
export function computeSunLightDirection(
  sunPos: Vec3Tuple,
  bodyPos: Vec3Tuple,
  earthVisibility = 0,
  saturnVisibility = 0,
): Vec3Tuple {
  const earthWeight = clamp01(earthVisibility);
  const saturnWeight = clamp01(saturnVisibility);
  const dx = sunPos[0] - bodyPos[0];
  const dy = sunPos[1] - bodyPos[1];
  const xyMag = Math.hypot(dx, dy) || 1;
  const dz = lerp(xyMag * 0.01, sunPos[2] - bodyPos[2], saturnWeight);
  const bodyDir = normalizeVec3([dx, dy, dz]);

  if (earthWeight <= 0) {
    return bodyDir;
  }
  if (earthWeight >= 1 && saturnWeight <= 0) {
    return EARTH_SUMMER_SUN_DIRECTION;
  }

  return normalizeVec3([
    lerp(bodyDir[0], EARTH_SUMMER_SUN_DIRECTION[0], earthWeight),
    lerp(bodyDir[1], EARTH_SUMMER_SUN_DIRECTION[1], earthWeight),
    lerp(bodyDir[2], EARTH_SUMMER_SUN_DIRECTION[2], earthWeight),
  ]);
}

/**
 * Enforces staged model loading: Earth during the intro, Saturn on departure, and
 * Black Hole only once the user starts scrolling toward Cielo profundo or hovers/selects it.
 */
export function shouldStartLoadingScene(scene: WebglSceneKind, ctx: ScenePreloadContext): boolean {
  switch (scene) {
    case "earth":
      return ctx.introProgress < 1;
    case "planetaria":
      return ctx.introProgress > 0;
    case "black-hole":
      return ctx.scrollProgress >= 0.08 || ctx.blackHoleRequested;
    default:
      return false;
  }
}

/**
 * Computes per-frame angular and shader deltas for ambient motion; respects `paused`
 * regardless of initial `prefers-reduced-motion` so explicit user resume animates all bodies.
 */
export function computeAmbientMotionDelta(
  paused: boolean,
  dtSeconds: number,
  options: { readonly isIntroActive: boolean; readonly blackHoleVisible: boolean },
): AmbientMotionDelta {
  if (paused || !Number.isFinite(dtSeconds) || dtSeconds <= 0) {
    return { earthSpin: 0, saturnSpin: 0, blackHoleSpin: 0, cloudSeconds: 0, diskSeconds: 0 };
  }
  return {
    earthSpin: dtSeconds * 0.045,
    saturnSpin: dtSeconds * 0.07,
    blackHoleSpin: dtSeconds * 0.08,
    cloudSeconds: options.isIntroActive ? dtSeconds : 0,
    diskSeconds: options.blackHoleVisible ? dtSeconds : 0,
  };
}
