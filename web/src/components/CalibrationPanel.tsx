import { DEFAULT_THRESHOLDS, EMOTION_NAMES, PRACTICE_EMOTIONS, type EmotionThresholds, type PracticeEmotion } from "../RuntimeSettings";

import { FEATURE_NAMES, type PracticeReport } from "../game/Calibration";
import { DEFAULT_FEATURE_GATES, type FeatureGates } from "../game/ActionController";
import type { CameraPanelSnapshot } from "./CameraPanel";

export function CalibrationPanel({ thresholds, gates, snapshot, report, onThresholds, onMeasure, onPlay }: {
  thresholds: EmotionThresholds;
  gates: FeatureGates;
  snapshot: CameraPanelSnapshot;
  report: PracticeReport | null;
  onThresholds: (value: EmotionThresholds, gates: FeatureGates, reset?: boolean) => void;
  onMeasure: (emotion: PracticeEmotion) => void;
  onPlay: () => void;
}) {
  const measuring = report !== null && !report.finished;
  const suggestion = report?.suggested;
  const gate = suggestion?.gate;
  const percent = (n: number) => report?.count ? Math.round(n / report.count * 100) + "%" : "—";
  return <section className="calibration-panel" aria-labelledby="practice-title">
    <h2 id="practice-title">表情の練習・感度調整</h2>
    <p>まず無表情を測定し、次に練習したい表情を3秒ずつ2回測定してください。</p>
    <div className="practice-features">
      {(Object.keys(FEATURE_NAMES) as (keyof FeatureGates)[]).map(key =>
        <div key={key}>{FEATURE_NAMES[key]} <b>{snapshot.features?.[key].toFixed(2) ?? "—"}</b> / {gates[key].toFixed(2)}</div>)}
    </div>
    <p>現在値 / 発動の目安 ・ {snapshot.uncertain ? "判定不能" : snapshot.emotion === "neutral" ? "通常走行" :
      snapshot.eligible ? "発動条件をクリア" : "発動条件を満たしていません"}</p>
    <div className="calibration-controls">
      {PRACTICE_EMOTIONS.map((emotion) => <div className="calibration-row" key={emotion}>
        <label htmlFor={`threshold-${emotion}`}>{EMOTION_NAMES[emotion]} <output>{Math.round(thresholds[emotion] * 100)}%</output></label>
        <input id={`threshold-${emotion}`} disabled={measuring} type="range" min="40" max="85" step="1" value={Math.round(thresholds[emotion] * 100)} onChange={(event) => onThresholds({ ...thresholds, [emotion]: Number(event.target.value) / 100 }, gates)} />
        <button type="button" disabled={report !== null && !report.finished} onClick={() => onMeasure(emotion)}>{EMOTION_NAMES[emotion]}を測定</button>
      </div>)}
    </div>
    <div className="practice-report" role="status" aria-live="polite">
      {report === null ? "測定結果はこの画面だけに表示されます。" : <>
        <strong>{EMOTION_NAMES[report.target]}：{report.finished ? "測定完了" : "測定中…"}</strong>
        <p>表情一致 {report.matched} / {report.count} 回（{percent(report.matched)}）
          {report.target !== "neutral" && <>・発動条件クリア {report.eligible} 回（{percent(report.eligible)}）</>}・判定不能 {report.uncertain} 回</p>
        <p>別の表情 {report.count - report.matched - report.uncertain} 回・初回一致まで {report.latencyMs === null ? "未検出" : `${Math.round(report.latencyMs)} ms`}</p>
        {report.finished && <p>有効な測定 {report.attempts} / 2 回 ・ {suggestion ? "推奨値を確認してください。" : "もう一度測定してください。"}</p>}
        {suggestion && <button type="button" className="apply-calibration" onClick={() =>
          onThresholds({ ...thresholds, [report.target]: suggestion.confidence }, gate ? { ...gates, [gate.key]: gate.value } : gates)}>
          推奨値を適用 ・ {EMOTION_NAMES[report.target]} {Math.round(suggestion.confidence * 100)}%
          {gate && `・${FEATURE_NAMES[gate.key]} ${gate.value.toFixed(2)}`}
        </button>}
      </>}
    </div>
    <p className="practice-disclaimer">一致率は今回の練習の目安です。感度を上げると誤反応も増えます。映像や測定履歴は保存せず、設定のみ端末に保存します。</p>
    <div className="practice-actions">
      <button type="button" disabled={measuring} onClick={() => onThresholds({ ...DEFAULT_THRESHOLDS }, { ...DEFAULT_FEATURE_GATES }, true)}>感度を初期値に戻す</button>
      <button type="button" className="primary-button" onClick={onPlay}>この設定でゲーム開始</button>
    </div>
  </section>;
}
