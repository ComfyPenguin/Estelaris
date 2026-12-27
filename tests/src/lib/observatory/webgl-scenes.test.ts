import { describe, expect, it } from "vitest";
import {
  EARTH_BASE_EULER,
  EARTH_NORTH_POLE_WORLD,
  EARTH_REVEAL_END,
  EARTH_SUMMER_DECLINATION_DEG,
  EARTH_SUMMER_SUN_DIRECTION,
  EARTH_Y_ROTATION,
  computeAmbientMotionDelta,
  computeIntroCameraZ,
  computeIntroJourneyState,
  computeSaturnArrivalPosition,
  computeSolarAppearance,
  computeResponsiveStageLayout,
  computeScrollJourneyState,
  computeScrollPanPositions,
  computeSunLightDirection,
  createSceneFrameBudget,
  getEffectiveAnisotropy,
  getStagePixelRatio,
  shouldStartLoadingScene,
} from "@/lib/observatory/webgl-scenes";

describe("WebGL 3D procedural scenes", () => {
  it("pulls back from Earth and approaches Saturn with a fixed field of view", () => {
    const start = computeIntroJourneyState(0);
    expect(start.earthAlpha).toBe(1);
    expect(start.earthZOffset).toBe(0);
    expect(start.saturnAlpha).toBe(0);

    const cruise = computeIntroJourneyState(0.52);
    expect(cruise.earthZOffset).toBeLessThan(-15);
    expect(cruise.fovRad).toBe(start.fovRad);

    const end = computeIntroJourneyState(1);
    expect(end.earthAlpha).toBe(0);
    expect(end.saturnAlpha).toBe(1);
    expect(end.saturnArrival).toBe(1);
    expect(end.fovRad).toBeCloseTo(0.768, 3);

    const reducedStart = computeIntroJourneyState(0, true);
    expect(reducedStart.earthAlpha).toBe(1);
    expect(reducedStart.saturnAlpha).toBe(0);

    const reducedEarthFade = computeIntroJourneyState(0.24, true);
    expect(reducedEarthFade.earthAlpha).toBeGreaterThan(0);
    expect(reducedEarthFade.earthAlpha).toBeLessThan(1);
    expect(reducedEarthFade.saturnAlpha).toBe(0);

    const reducedMid = computeIntroJourneyState(0.5, true);
    expect(reducedMid.earthZOffset).toBe(0);
    expect(reducedMid.saturnArrival).toBe(1);
    expect(reducedMid.fovRad).toBeCloseTo(0.768, 5);
    expect(reducedMid.earthAlpha).toBe(0);
    expect(reducedMid.saturnAlpha).toBe(0);

    const reducedSaturnFade = computeIntroJourneyState(0.76, true);
    expect(reducedSaturnFade.earthAlpha).toBe(0);
    expect(reducedSaturnFade.saturnAlpha).toBeGreaterThan(0);
    expect(reducedSaturnFade.saturnAlpha).toBeLessThan(1);
  });

  it("departs Earth immediately without an initial dwell or mid-pullback stall across desktop and mobile", () => {
    for (const aspect of [16 / 9, 390 / 844]) {
      const layout = computeResponsiveStageLayout(aspect);
      const distanceAt = (t: number) => {
        const journey = computeIntroJourneyState(t, false);
        const camZ = computeIntroCameraZ(layout, t, journey, false);
        return camZ - (layout.earthPos[2] + journey.earthZOffset);
      };

      const startJourney = computeIntroJourneyState(0.02, false);
      expect(startJourney.earthRevealFactor).toBeGreaterThan(0);
      expect(startJourney.earthZOffset).toBeLessThan(0);
      expect(distanceAt(0.02)).toBeGreaterThan(distanceAt(0));

      let prevSpeed = -1;
      for (let i = 1; i <= 27; i++) {
        const t = i * 0.02;
        const speed = (distanceAt(t) - distanceAt(t - 0.02)) / 0.02;
        expect(speed).toBeGreaterThan(prevSpeed);
        prevSpeed = speed;
      }

      const camZAt = (t: number) =>
        computeIntroCameraZ(layout, t, computeIntroJourneyState(t, false), false);
      expect(
        Math.abs(camZAt(EARTH_REVEAL_END - 0.0001) - camZAt(EARTH_REVEAL_END + 0.0001)),
      ).toBeLessThan(0.01);
      expect(camZAt(0)).toBe(layout.earthStartDist);
      expect(camZAt(1)).toBe(layout.saturnDist);

      expect(computeIntroCameraZ(layout, 0.25, computeIntroJourneyState(0.25, true), true)).toBe(
        layout.earthStartDist,
      );
      expect(computeIntroCameraZ(layout, 0.75, computeIntroJourneyState(0.75, true), true)).toBe(
        layout.saturnDist,
      );
    }
  });

  it("settles the solar glare and dims the disc continuously before reaching Saturn", () => {
    const earth = computeSolarAppearance(0, 1);
    const transit = computeSolarAppearance(0.5, 1);
    const approach = computeSolarAppearance(0.95, 1);
    const saturn = computeSolarAppearance(1, 1);

    expect(earth).toEqual({ opacity: 1, lensLook: 1, ghostOpacity: 1 });
    expect(transit.lensLook).toBeGreaterThan(saturn.lensLook);
    expect(transit.lensLook).toBeLessThan(earth.lensLook);
    expect(transit.ghostOpacity).toBe(0);
    expect(transit.opacity).toBeLessThan(earth.opacity);
    expect(transit.opacity).toBeGreaterThan(saturn.opacity);
    expect(approach).toEqual(saturn);
    expect(computeSolarAppearance(1, 0).opacity).toBe(0);
  });

  it("brings Saturn forward from behind the camera and outside the right edge", () => {
    for (const aspect of [16 / 9, 390 / 844]) {
      const layout = computeResponsiveStageLayout(aspect);
      const cameraZ = layout.saturnDist;
      const start = computeSaturnArrivalPosition(
        layout,
        cameraZ,
        computeIntroJourneyState(0.61).saturnArrival,
      );
      const mid = computeSaturnArrivalPosition(
        layout,
        cameraZ,
        computeIntroJourneyState(0.78).saturnArrival,
      );
      const end = computeSaturnArrivalPosition(
        layout,
        cameraZ,
        computeIntroJourneyState(1).saturnArrival,
      );

      expect(start[2] - 4.55 * layout.saturnScale).toBeGreaterThan(cameraZ);
      expect(start[0]).toBeGreaterThan(mid[0]);
      expect(mid[0]).toBeGreaterThan(end[0]);
      expect(mid[2]).toBeLessThan(cameraZ);
      expect(mid[2]).toBeGreaterThan(end[2]);
      expect(end).toEqual(layout.saturnPos);
    }
  });

  it("frames the opening Earth below a rising horizon, with the Sun in the upper-left sky", () => {
    for (const aspect of [390 / 844, 1.28, 16 / 9, 2.04]) {
      const layout = computeResponsiveStageLayout(aspect);
      const halfHeight = Math.tan(0.768 / 2);
      const depth = layout.earthStartDist;
      const radius = 3.2 * layout.earthScale;
      const [x, y] = layout.earthPos;
      // Intersect a camera ray with Earth's sphere to sample the visible face.
      function nearSurfaceDepth(dx: number, dy: number) {
        const rayLengthSq = dx * dx + dy * dy + 1;
        const projection = x * dx + y * dy + depth;
        const disc =
          projection ** 2 - rayLengthSq * (x * x + y * y + depth * depth - radius * radius);
        return disc < 0 ? null : (projection - Math.sqrt(disc)) / rayLengthSq;
      }
      const light = computeSunLightDirection(layout.sunPos, layout.earthPos, 1);
      let surfaceSamples = 0;
      let nightSamples = 0;
      for (let row = 0; row < 20; row++) {
        for (let col = 0; col < 32; col++) {
          const dx = ((2 * (col + 0.5)) / 32 - 1) * halfHeight * aspect;
          const dy = (1 - (2 * (row + 0.5)) / 20) * halfHeight;
          const z = nearSurfaceDepth(dx, dy);
          if (z === null) continue;
          surfaceSamples++;
          if ((dx * z - x) * light[0] + (dy * z - y) * light[1] + (depth - z) * light[2] < 0)
            nightSamples++;
        }
      }
      expect(nightSamples / surfaceSamples).toBeGreaterThan(0.3);
      expect(nightSamples / surfaceSamples).toBeLessThan(0.65);
      expect(depth / radius).toBeGreaterThan(1.5);
      expect(nearSurfaceDepth(-0.8 * halfHeight * aspect, 0.4 * halfHeight)).toBeNull();
      expect(nearSurfaceDepth(0, -0.9 * halfHeight)).not.toBeNull();
      expect(nearSurfaceDepth(0.7 * halfHeight * aspect, -0.2 * halfHeight)).not.toBeNull();
    }
  });

  it("keeps Earth prominently framed with a clearly visible night hemisphere across narrow and portrait viewports", () => {
    const halfHeight = Math.tan(0.768 / 2);
    for (const aspect of [360 / 800, 390 / 844, 495 / 929, 640 / 900, 768 / 1024, 0.92]) {
      const layout = computeResponsiveStageLayout(aspect);
      const depth = layout.earthStartDist;
      const radius = 3.2 * layout.earthScale;
      const [x, y] = layout.earthPos;

      function nearSurfaceDepth(dx: number, dy: number) {
        const rayLengthSq = dx * dx + dy * dy + 1;
        const projection = x * dx + y * dy + depth;
        const disc =
          projection ** 2 - rayLengthSq * (x * x + y * y + depth * depth - radius * radius);
        return disc < 0 ? null : (projection - Math.sqrt(disc)) / rayLengthSq;
      }

      const light = computeSunLightDirection(layout.sunPos, layout.earthPos, 1);
      let surfaceSamples = 0;
      let nightSamples = 0;
      const totalSamples = 20 * 32;
      for (let row = 0; row < 20; row++) {
        for (let col = 0; col < 32; col++) {
          const dx = ((2 * (col + 0.5)) / 32 - 1) * halfHeight * aspect;
          const dy = (1 - (2 * (row + 0.5)) / 20) * halfHeight;
          const z = nearSurfaceDepth(dx, dy);
          if (z === null) continue;
          surfaceSamples++;
          if ((dx * z - x) * light[0] + (dy * z - y) * light[1] + (depth - z) * light[2] < 0)
            nightSamples++;
        }
      }

      expect(surfaceSamples / totalSamples).toBeGreaterThan(0.5);
      expect(nightSamples / surfaceSamples).toBeGreaterThan(0.45);
      expect(nightSamples / surfaceSamples).toBeLessThan(0.65);
      expect(nightSamples / totalSamples).toBeGreaterThan(0.25);
      expect(Math.abs(layout.earthPos[0])).toBeGreaterThan(0.5);
      expect(depth / radius).toBeGreaterThan(1.5);
      expect(nearSurfaceDepth(-0.8 * halfHeight * aspect, 0.4 * halfHeight)).toBeNull();
      expect(nearSurfaceDepth(0, -0.9 * halfHeight)).not.toBeNull();
      expect(nearSurfaceDepth(0.7 * halfHeight * aspect, -0.2 * halfHeight)).not.toBeNull();
    }

    const justBelow = computeResponsiveStageLayout(0.99);
    const desktopEdge = computeResponsiveStageLayout(1.0);
    expect(Math.abs(justBelow.earthStartDist - desktopEdge.earthStartDist)).toBeLessThan(0.1);
    expect(Math.abs(justBelow.earthPos[0] - desktopEdge.earthPos[0])).toBeLessThan(0.1);
    expect(Math.abs(justBelow.earthPos[1] - desktopEdge.earthPos[1])).toBeLessThan(0.1);
  });

  it("frames Saturn close to the right edge and keeps the Sun in the upper-left", () => {
    const fovRad = 0.768;
    const tanHalfFov = Math.tan(fovRad / 2);

    for (const aspect of [1280 / 720, 390 / 844]) {
      const layout = computeResponsiveStageLayout(aspect);

      // Every celestial body is framed off-center horizontally
      expect(Math.abs(layout.earthPos[0])).toBeGreaterThan(0.5);
      expect(Math.abs(layout.saturnPos[0])).toBeGreaterThan(0.4);
      expect(layout.saturnPos[0]).toBeGreaterThan(0);

      const saturnHalfHeight = layout.saturnDist * tanHalfFov;
      expect(layout.saturnPos[0] / (saturnHalfHeight * aspect)).toBeGreaterThan(0.35);
      expect(layout.saturnPos[1] / saturnHalfHeight).toBeLessThan(-0.3);
      expect((4.55 * layout.saturnScale) / saturnHalfHeight).toBeGreaterThan(1.5);

      // Distant Sun projects cleanly into upper-left sky on both desktop and mobile
      const depthFromSaturn = layout.saturnDist - layout.sunPos[2];
      const sunHalfH = depthFromSaturn * tanHalfFov;
      const sunHalfW = sunHalfH * aspect;
      const sunNdcX = layout.sunPos[0] / sunHalfW;
      const sunNdcY = layout.sunPos[1] / sunHalfH;
      expect(sunNdcX).toBeGreaterThan(-0.92);
      expect(sunNdcX).toBeLessThan(-0.35);
      expect(sunNdcY).toBeGreaterThan(0.42);
      expect(sunNdcY).toBeLessThan(0.86);
    }
  });

  it("limits the deep-sky buffer to the lab budget without reducing Saturn resolution", () => {
    const wide = getStagePixelRatio(3840, 2160, 2, "high", true);
    expect(3840 * 2160 * wide ** 2).toBeCloseTo(2100000, 1);
    expect(getStagePixelRatio(3840, 2160, 2, "high", false)).toBe(2);
    expect(getStagePixelRatio(390, 844, 3, "mobile", true)).toBe(2);
    expect(getStagePixelRatio(390, 844, 3, "mobile", false)).toBe(1.5);
    expect(getStagePixelRatio(1440, 810, 1, "high", true)).toBe(1);
  });

  it("preserves at least one sample per CSS pixel on a slow, high-DPI Saturn view", () => {
    const budget = createSceneFrameBudget();
    const ratio = getStagePixelRatio(390, 844, 3, "mobile", false);
    for (let frame = 0; frame < 20; frame++) {
      const scale = budget.sample(frame * 70, 1 / ratio);
      expect(scale! * ratio).toBeGreaterThanOrEqual(1);
    }
    expect(budget.sample(1400, 1 / ratio)).toBeLessThan(1);
    budget.reset();
    expect(budget.sample(1410, 1 / ratio)).toBe(1);
  });

  it("limits settled scenes to 30 fps without catching up on missed frames", () => {
    for (const hz of [60, 90, 120, 144]) {
      const budget = createSceneFrameBudget();
      let count = 0;
      for (let frame = 0; frame < hz; frame++) {
        if (budget.sample((frame * 1000) / hz) !== null) count++;
      }
      expect(count).toBe(30);
      expect(budget.sample(2500)).not.toBeNull();
      expect(budget.sample(2505)).toBeNull();
    }
  });

  it("reduces GPU load during slow animation and restores detail after pause or recovery", () => {
    const budget = createSceneFrameBudget();
    expect(budget.sample(0)).toBe(1);
    for (let frame = 1; frame <= 10; frame++) budget.sample(frame * 100);
    expect(budget.sample(1100)).toBe(0.5);
    for (let frame = 1; frame <= 24; frame++) budget.sample(1100 + frame * 16);
    const recovered = budget.sample(1550);
    expect(recovered).toBeGreaterThan(0.5);
    expect(recovered).toBeLessThan(1);
    budget.reset();
    expect(budget.sample(1580)).toBe(1);
  });

  it("ignores long hidden-tab pauses so returning to the tab keeps full resolution", () => {
    const budget = createSceneFrameBudget();
    expect(budget.sample(0)).toBe(1);
    expect(budget.sample(34)).toBe(1);
    expect(budget.sample(15_000)).toBe(1);
    expect(budget.sample(15_034)).toBe(1);
  });

  it("frames Gargantua to the left of the copy at the approved desktop and portrait sizes", () => {
    for (const [width, height, x, y] of [
      [1440, 810, 0.29, 0.535],
      [1643, 1290, 0.3066, 0.5423],
      [390, 844, 0.37, 0.57],
    ] as const) {
      const aspect = width / height;
      const layout = computeResponsiveStageLayout(aspect);
      const halfHeight = layout.blackHoleDist * Math.tan(0.768 / 2);
      const centerX = 0.5 + layout.blackHolePos[0] / (2 * halfHeight * aspect);
      const centerY = 0.5 + layout.blackHolePos[1] / (2 * halfHeight);
      const shadowRadius = (layout.blackHoleScale * height) / (2 * halfHeight);
      expect(centerX).toBeCloseTo(x, 3);
      expect(centerY).toBeCloseTo(y, 3);
      expect(shadowRadius).toBeCloseTo(Math.min(width * 0.19, height * 0.171), 3);
      expect(centerX * width - shadowRadius).toBeGreaterThan(0);
    }
  });

  it("keeps the field of view fixed throughout the round trip from Saturn to the black hole", () => {
    const start = computeScrollJourneyState(0);
    expect(start.saturnAlpha).toBe(1);
    expect(start.blackHoleAlpha).toBe(0);
    expect(start.sunAlpha).toBe(1);
    expect(start.saturnZOffset).toBe(0);

    const mid = computeScrollJourneyState(0.5);
    expect(mid.saturnAlpha).toBeLessThan(0.1);
    expect(mid.fovRad).toBe(start.fovRad);
    expect(computeScrollJourneyState(0.5)).toEqual(mid);

    const end = computeScrollJourneyState(1);
    expect(end.saturnAlpha).toBe(0);
    expect(end.blackHoleAlpha).toBe(1);
    expect(end.sunAlpha).toBe(0);
    expect(end.blackHoleZOffset).toBe(0);
    expect(end.fovRad).toBe(start.fovRad);

    const reduced = computeScrollJourneyState(0.5, true);
    expect(reduced.saturnZOffset).toBe(0);
    expect(reduced.blackHoleZOffset).toBe(0);
  });

  it("pans camera and parallax layers horizontally between Saturn and the black hole without Z depth jump", () => {
    const samples = [0, 0.18, 0.37, 0.44, 0.5, 0.56, 0.63, 0.82, 1];
    let prevPan = -1;
    for (const t of samples) {
      const state = computeScrollJourneyState(t, false);
      expect(state.saturnZOffset).toBe(0);
      expect(state.blackHoleZOffset).toBe(0);
      expect(state.panProgress).toBeGreaterThanOrEqual(prevPan);
      prevPan = state.panProgress;

      if (t === 0 || t === 1) {
        expect(state.panSpeed).toBe(0);
      } else if (t >= 0.37 && t <= 0.63) {
        expect(state.panSpeed).toBe(1);
      }

      if (t <= 0.37) {
        expect(state.saturnAlpha).toBe(1);
        expect(state.cameraDepthMix).toBe(0);
      }
      if (t >= 0.41 && t <= 0.59) {
        expect(state.saturnAlpha).toBe(0);
        expect(state.blackHoleAlpha).toBe(0);
      }
      if (t >= 0.63) {
        expect(state.blackHoleAlpha).toBe(1);
        expect(state.cameraDepthMix).toBe(1);
      }
    }

    const midpoint = computeScrollJourneyState(0.5, false);
    expect(midpoint.saturnAlpha).toBe(0);
    expect(midpoint.blackHoleAlpha).toBe(0);
    expect(midpoint.panSpeed).toBe(1);

    const reducedMid = computeScrollJourneyState(0.5, true);
    expect(reducedMid.panProgress).toBe(0);
    expect(reducedMid.panSpeed).toBe(0);
    expect(reducedMid.saturnPanFactor).toBe(0);
    expect(reducedMid.blackHolePanFactor).toBe(0);
    expect(reducedMid.sunPanFactor).toBe(0);
    expect(reducedMid.saturnZOffset).toBe(0);
    expect(reducedMid.blackHoleZOffset).toBe(0);
    expect(reducedMid.saturnAlpha).toBe(0);
    expect(reducedMid.blackHoleAlpha).toBe(0);
    expect(reducedMid.cameraDepthMix).toBeCloseTo(0.5, 5);
    expect(computeScrollJourneyState(0.45, true).cameraDepthMix).toBe(0);
    expect(computeScrollJourneyState(0.55, true).cameraDepthMix).toBe(1);

    const tanHalfFov = Math.tan(0.768 / 2);
    for (const aspect of [1280 / 720, 2560 / 1080, 390 / 844]) {
      const layout = computeResponsiveStageLayout(aspect);

      const startPos = computeScrollPanPositions(layout, aspect, computeScrollJourneyState(0));
      expect(startPos.saturnPos).toEqual(layout.saturnPos);
      expect(startPos.sunPos).toEqual(layout.sunPos);

      const earlyPos = computeScrollPanPositions(layout, aspect, computeScrollJourneyState(0.2));
      const exitPos = computeScrollPanPositions(layout, aspect, computeScrollJourneyState(0.37));
      expect(earlyPos.saturnPos[0]).toBeLessThan(startPos.saturnPos[0]);
      expect(exitPos.saturnPos[0]).toBeLessThan(earlyPos.saturnPos[0]);
      expect(earlyPos.sunPos[0]).toBeLessThan(startPos.sunPos[0]);
      expect(exitPos.sunPos[0]).toBeLessThan(earlyPos.sunPos[0]);
      expect(earlyPos.saturnPos[1]).toBe(layout.saturnPos[1]);
      expect(earlyPos.saturnPos[2]).toBe(layout.saturnPos[2]);
      expect(earlyPos.sunPos[1]).toBe(layout.sunPos[1]);
      expect(earlyPos.sunPos[2]).toBe(layout.sunPos[2]);

      const saturnOrbitRadius = 7.8 * layout.saturnScale;
      const saturnMaxHalfWidth =
        (layout.saturnDist + saturnOrbitRadius * 0.65) * tanHalfFov * aspect;
      expect(exitPos.saturnPos[0] + 7.57 * layout.saturnScale).toBeLessThan(-saturnMaxHalfWidth);

      const enterPos = computeScrollPanPositions(layout, aspect, computeScrollJourneyState(0.63));
      const bhHalfWidth = layout.blackHoleDist * tanHalfFov * aspect;
      expect(enterPos.blackHolePos[0] - (14.0 / 4.25) * layout.blackHoleScale).toBeGreaterThan(
        bhHalfWidth,
      );

      const approachPos = computeScrollPanPositions(
        layout,
        aspect,
        computeScrollJourneyState(0.81),
      );
      const endPos = computeScrollPanPositions(layout, aspect, computeScrollJourneyState(1));
      expect(approachPos.blackHolePos[0]).toBeLessThan(enterPos.blackHolePos[0]);
      expect(endPos.blackHolePos[0]).toBeLessThan(approachPos.blackHolePos[0]);
      expect(approachPos.blackHolePos[1]).toBe(layout.blackHolePos[1]);
      expect(approachPos.blackHolePos[2]).toBe(layout.blackHolePos[2]);
      expect(endPos.blackHolePos).toEqual(layout.blackHolePos);

      const reducedPos = computeScrollPanPositions(
        layout,
        aspect,
        computeScrollJourneyState(0.5, true),
      );
      expect(reducedPos.saturnPos).toEqual(layout.saturnPos);
      expect(reducedPos.blackHolePos).toEqual(layout.blackHolePos);
      expect(reducedPos.sunPos).toEqual(layout.sunPos);
    }
  });

  it("aligns directional light vector to apparent Sun position relative to active body", () => {
    const earthLight = computeSunLightDirection([-14, 8, -24], [2.4, -1.6, 0], 1);
    expect(earthLight[2]).toBeGreaterThan(-0.7);
    expect(earthLight[2]).toBeLessThan(-0.45);
    expect(earthLight[0]).toBeLessThan(0);
    const sunDir = computeSunLightDirection([-14, 8, -24], [2.4, -1.6, 0]);
    const len = Math.hypot(sunDir[0], sunDir[1], sunDir[2]);
    expect(len).toBeCloseTo(1, 5);
    // Upper-left Sun relative to right-placed planet means -X, +Y, with front-quarter +Z fill
    expect(sunDir[0]).toBeLessThan(0);
    expect(sunDir[1]).toBeGreaterThan(0);
    expect(sunDir[2]).toBeGreaterThan(0);
  });

  it("keeps Earth solar illumination physically consistent with Northern Hemisphere summer regardless of viewport aspect ratio", () => {
    expect(EARTH_SUMMER_DECLINATION_DEG).toBe(23.44);
    expect(EARTH_BASE_EULER).toEqual([0.16, 0.45, 0.1]);
    expect(EARTH_Y_ROTATION).toBeCloseTo(Math.PI + 2 * Math.asin(0.020334109663963318), 10);

    const poleLen = Math.hypot(...EARTH_NORTH_POLE_WORLD);
    const sunLen = Math.hypot(...EARTH_SUMMER_SUN_DIRECTION);
    expect(poleLen).toBeCloseTo(1, 6);
    expect(sunLen).toBeCloseTo(1, 6);

    const aspects = [360 / 800, 390 / 844, 495 / 929, 768 / 1024, 1.0, 1.28, 16 / 9, 2.04];
    const baseline = computeSunLightDirection(
      computeResponsiveStageLayout(16 / 9).sunPos,
      computeResponsiveStageLayout(16 / 9).earthPos,
      1,
    );

    for (const aspect of aspects) {
      const layout = computeResponsiveStageLayout(aspect);
      const earthDir = computeSunLightDirection(layout.sunPos, layout.earthPos, 1);
      expect(Math.hypot(...earthDir)).toBeCloseTo(1, 6);

      const dotNorth =
        earthDir[0] * EARTH_NORTH_POLE_WORLD[0] +
        earthDir[1] * EARTH_NORTH_POLE_WORLD[1] +
        earthDir[2] * EARTH_NORTH_POLE_WORLD[2];
      const declinationDeg = (Math.asin(Math.max(-1, Math.min(1, dotNorth))) * 180) / Math.PI;
      expect(Math.abs(declinationDeg)).toBeLessThanOrEqual(23.4401);
      expect(declinationDeg).toBeCloseTo(23.44, 2);

      const distFromBaseline = Math.hypot(
        earthDir[0] - baseline[0],
        earthDir[1] - baseline[1],
        earthDir[2] - baseline[2],
      );
      expect(distFromBaseline).toBeLessThan(1e-6);
    }

    const desktopLayout = computeResponsiveStageLayout(16 / 9);
    const saturnDir = computeSunLightDirection(desktopLayout.sunPos, desktopLayout.saturnPos, 0, 1);
    const blended = computeSunLightDirection(
      desktopLayout.sunPos,
      desktopLayout.saturnPos,
      0.5,
      0.5,
    );
    expect(Math.hypot(...blended)).toBeCloseTo(1, 6);
    const dotEarth =
      blended[0] * EARTH_SUMMER_SUN_DIRECTION[0] +
      blended[1] * EARTH_SUMMER_SUN_DIRECTION[1] +
      blended[2] * EARTH_SUMMER_SUN_DIRECTION[2];
    const dotSaturn =
      blended[0] * saturnDir[0] + blended[1] * saturnDir[1] + blended[2] * saturnDir[2];
    expect(dotEarth).toBeGreaterThan(
      saturnDir[0] * EARTH_SUMMER_SUN_DIRECTION[0] +
        saturnDir[1] * EARTH_SUMMER_SUN_DIRECTION[1] +
        saturnDir[2] * EARTH_SUMMER_SUN_DIRECTION[2],
    );
    expect(dotSaturn).toBeGreaterThan(
      saturnDir[0] * EARTH_SUMMER_SUN_DIRECTION[0] +
        saturnDir[1] * EARTH_SUMMER_SUN_DIRECTION[1] +
        saturnDir[2] * EARTH_SUMMER_SUN_DIRECTION[2],
    );
  });

  it("lights Saturn along the full planet-to-Sun vector on desktop and mobile", () => {
    for (const aspect of [16 / 9, 390 / 844]) {
      const { sunPos, saturnPos } = computeResponsiveStageLayout(aspect);
      const offset = sunPos.map((coordinate, axis) => coordinate - saturnPos[axis]!);
      const distance = Math.hypot(...offset);
      const sunDir = computeSunLightDirection(sunPos, saturnPos, 0, 1);
      sunDir.forEach((component, axis) => {
        expect(component).toBeCloseTo(offset[axis]! / distance, 6);
      });
    }
  });

  it("gates model downloads progressively so only Earth loads at startup", () => {
    const opening = {
      introProgress: 0,
      scrollProgress: 0,
      blackHoleRequested: false,
    };
    expect(shouldStartLoadingScene("earth", opening)).toBe(true);
    expect(shouldStartLoadingScene("planetaria", opening)).toBe(false);
    expect(shouldStartLoadingScene("black-hole", opening)).toBe(false);

    const duringOrbit = { ...opening, introProgress: 0.1 };
    expect(shouldStartLoadingScene("planetaria", { ...opening, introProgress: 0.001 })).toBe(true);
    expect(shouldStartLoadingScene("earth", { ...opening, introProgress: 1 })).toBe(false);
    expect(shouldStartLoadingScene("planetaria", duringOrbit)).toBe(true);
    expect(shouldStartLoadingScene("black-hole", duringOrbit)).toBe(false);

    expect(shouldStartLoadingScene("black-hole", { ...duringOrbit, scrollProgress: 0.12 })).toBe(
      true,
    );
    expect(
      shouldStartLoadingScene("black-hole", { ...duringOrbit, blackHoleRequested: true }),
    ).toBe(true);
  });

  it("clamps GPU max anisotropy safely into [1, 8] for crisp oblique textures", () => {
    expect(getEffectiveAnisotropy(0)).toBe(1);
    expect(getEffectiveAnisotropy(-4)).toBe(1);
    expect(getEffectiveAnisotropy(Number.NaN)).toBe(1);
    expect(getEffectiveAnisotropy(Number.POSITIVE_INFINITY)).toBe(1);
    expect(getEffectiveAnisotropy(4)).toBe(4);
    expect(getEffectiveAnisotropy(4.9)).toBe(4);
    expect(getEffectiveAnisotropy(16)).toBe(8);
    expect(getEffectiveAnisotropy(32)).toBe(8);
  });

  it("advances Earth, Saturn, and black-hole ambient spin whenever unpaused and stalls safely when paused", () => {
    expect(
      computeAmbientMotionDelta(true, 0.016, { isIntroActive: true, blackHoleVisible: true }),
    ).toEqual({
      earthSpin: 0,
      saturnSpin: 0,
      blackHoleSpin: 0,
      cloudSeconds: 0,
      diskSeconds: 0,
    });

    expect(
      computeAmbientMotionDelta(false, Number.NaN, {
        isIntroActive: true,
        blackHoleVisible: true,
      }),
    ).toEqual({
      earthSpin: 0,
      saturnSpin: 0,
      blackHoleSpin: 0,
      cloudSeconds: 0,
      diskSeconds: 0,
    });

    const active = computeAmbientMotionDelta(false, 0.5, {
      isIntroActive: true,
      blackHoleVisible: false,
    });
    expect(active.earthSpin).toBeCloseTo(0.0225, 6);
    expect(active.saturnSpin).toBeCloseTo(0.035, 6);
    expect(active.blackHoleSpin).toBeCloseTo(0.04, 6);
    expect(active.cloudSeconds).toBeCloseTo(0.5, 6);
    expect(active.diskSeconds).toBe(0);

    const deepSky = computeAmbientMotionDelta(false, 0.5, {
      isIntroActive: false,
      blackHoleVisible: true,
    });
    expect(deepSky.cloudSeconds).toBe(0);
    expect(deepSky.diskSeconds).toBeCloseTo(0.5, 6);
  });
});
