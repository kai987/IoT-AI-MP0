import { describe, expect, it } from "vitest";
import { ActionController, DEFAULT_FEATURE_GATES } from "./ActionController";
import { Calibration, MEASURE_MS } from "./Calibration";
import type { VisionResult } from "../vision/types";

function sample(browFurrow: number, neutral = false): VisionResult {
  return {
    frameId: 1, timestampMs: 50, cameraWidth: 640, cameraHeight: 360, faceBox: null,
    inferenceMs: 10, aiFps: 10, faceCount: 1, emotion: neutral ? "neutral" : "anger",
    confidence: 0.6, candidate: null, margin: 0.3, uncertain: false, uncertaintyReason: null,
    features: { smile: 0, jawOpen: 0, mouthOpenRatio: 0, browFurrow, eyeWide: 0, browRaise: 0 },
    probabilities: [], qualityIssue: null,
  };
}

describe("personal calibration", () => {
  it("distinguishes a correct label from an eligible attack and uses the accepted gate", () => {
    const calibration = new Calibration();
    const controller = new ActionController();
    function measure(value: number, neutral = false) {
      calibration.start(neutral ? "neutral" : "anger", 0);
      for (let i = 0; i < 10; i++) calibration.observe(sample(value, neutral), 100 + i * 100, false, controller);
      return calibration.poll(MEASURE_MS);
    }
    measure(0.1, true);
    expect(measure(0.5)).toMatchObject({ matched: 10, eligible: 0, attempts: 1 });
    const report = measure(0.5);
    expect(report?.suggested?.gate).toEqual({ key: "browFurrow", value: 0.3 });
    expect(controller.update(sample(0.5), 1)).toBeNull();
    controller.setFeatureGates({ ...DEFAULT_FEATURE_GATES, browFurrow: report!.suggested!.gate!.value });
    expect(controller.update(sample(0.5), 2)?.action).toBe("attack");
    expect(measure(0.5)?.eligible).toBe(10);
  });

  it("excludes delayed results and never tunes on stale data", () => {
    const calibration = new Calibration();
    const controller = new ActionController();
    calibration.start("anger", 0);
    for (let i = 0; i < 20; i++) calibration.observe(sample(0.8), 200, true, controller);
    calibration.observe(sample(0.8), 3200, false, controller);
    expect(calibration.poll(3200)).toMatchObject({ count: 20, uncertain: 20, matched: 0, attempts: 0 });
    expect(calibration.poll(3600)).toBeNull();
  });
});
