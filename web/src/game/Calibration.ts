import type { PracticeEmotion } from "../RuntimeSettings";
import type { ActionController, FeatureGates } from "./ActionController";
import type { VisionResult } from "../vision/types";

export const FEATURE_FOR = { happiness: "smile", anger: "browFurrow", surprise: "jawOpen" } as const;
export const FEATURE_NAMES = { smile: "笑顔", browFurrow: "眉の収縮", jawOpen: "口の開き" };
export const MEASURE_MS = 3000;

export interface PracticeReport {
  target: PracticeEmotion;
  count: number;
  matched: number;
  eligible: number;
  uncertain: number;
  latencyMs: number | null;
  finished: boolean;
  attempts: number;
  suggested?: { confidence: number; gate?: { key: keyof FeatureGates; value: number } };
}

interface Observation extends FeatureGates { confidence: number }

function percentile(values: number[], fraction: number) {
  return values.sort((a, b) => a - b)[Math.floor((values.length - 1) * fraction)]!;
}

// 画像は保存せず、直近2回の数値だけを保持 / 每种表情只保留最近两轮数值，不存图像。
export class Calibration {
  private readonly history = new Map<PracticeEmotion, Observation[][]>();
  private observations: Observation[] = [];
  private startedAt = 0;
  private current: PracticeReport | null = null;

  clearReport(): void {
    this.current = null;
    this.observations = [];
  }

  start(target: PracticeEmotion, now: number): PracticeReport {
    this.startedAt = now;
    this.observations = [];
    this.current = { target, count: 0, matched: 0, eligible: 0, uncertain: 0, latencyMs: null,
      finished: false, attempts: this.history.get(target)?.length ?? 0 };
    return { ...this.current };
  }

  observe(result: VisionResult, receivedAt: number, stale: boolean, controller: ActionController): void {
    const report = this.current;
    if (!report || report.finished || result.timestampMs < this.startedAt || receivedAt - this.startedAt >= MEASURE_MS) return;
    report.count++;
    const matched = !stale && !result.uncertain && result.emotion === report.target;
    if (result.uncertain || stale) report.uncertain++;
    if (matched) {
      report.matched++;
      report.latencyMs ??= receivedAt - this.startedAt;
      if (controller.canStart(result)) report.eligible++;
    }
    // 低信頼でも候補が一致し、クラス間の差が十分なら調整に使用 / 仅纳入候选一致且类别差距足够的样本。
    const candidate = result.uncertaintyReason === "low-confidence" && result.candidate === report.target && result.margin >= 0.1;
    if (!stale && (matched || candidate) && result.features && !result.qualityIssue && result.confidence >= 0.4) {
      const { smile, jawOpen, browFurrow } = result.features;
      this.observations.push({ smile, jawOpen, browFurrow, confidence: result.confidence });
    }
  }

  poll(now: number): PracticeReport | null {
    const report = this.current;
    if (!report || report.finished) return null;
    if (now - this.startedAt >= MEASURE_MS) {
      report.finished = true;
      const rounds = this.history.get(report.target) ?? [];
      if (this.observations.length >= 6 && this.observations.length >= report.count / 2) {
        rounds.push(this.observations);
        if (rounds.length > 2) rounds.shift();
        this.history.set(report.target, rounds);
        report.attempts = rounds.length;
        if (rounds.length === 2) report.suggested = this.suggest(report.target, rounds.flat());
      }
    }
    return { ...report };
  }

  private suggest(target: PracticeEmotion, values: Observation[]): PracticeReport["suggested"] {
    const lowerPercentile = percentile(values.map(v => v.confidence), 0.2);
    const confidence = Math.min(85, Math.max(40, Math.floor(lowerPercentile * 100) - 3)) / 100;
    const key = target === "neutral" || target === "sadness" ? null : FEATURE_FOR[target];
    const baseline = this.history.get("neutral")?.flat();
    if (!baseline || !key) return { confidence };
    const low = percentile(baseline.map(v => v[key]), 0.9);
    const high = percentile(values.map(v => v[key]), 0.2);
    if (high - low < 0.08) return { confidence };
    return { confidence, gate: { key, value: Math.max(0.05, Math.round((low + high) * 50) / 100) } };
  }
}
