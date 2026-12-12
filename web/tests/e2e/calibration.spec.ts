import { expect, test } from "@playwright/test";

test("personal calibration distinguishes a match from a new attack and applies the saved gate", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  // 特徴量だけを合成し、実際の測定とゲームを通す / 仅模拟识别结果，使用实际练习与游戏逻辑。
  await page.addInitScript(() => {
    class ScriptedWorker extends EventTarget {
      postMessage(message: { type: string; frameId: number; timestampMs: number; bitmap?: ImageBitmap }) {
        const send = (data: unknown) => queueMicrotask(() => this.dispatchEvent(new MessageEvent("message", { data })));
        if (message.type === "INIT") send({ type: "READY", provider: "wasm" });
        if (message.type === "STOP") send({ type: "STOPPED" });
        if (message.type !== "FRAME") return;
        message.bitmap?.close();
        const neutral = !document.body.dataset.attack;
        send({ type: "RESULT", provider: "wasm", result: {
          frameId: message.frameId, timestampMs: message.timestampMs,
          emotion: neutral ? "neutral" : "anger", confidence: 0.6, margin: 0.3, candidate: null,
          uncertain: false, uncertaintyReason: null, qualityIssue: null, probabilities: Array(8).fill(0),
          features: { browFurrow: neutral ? 0.10 : 0.50, smile: 0.02, eyeWide: 0, jawOpen: 0.01, browRaise: 0, mouthOpenRatio: 0.02 },
          faceCount: 1, faceBox: null, cameraWidth: 640, cameraHeight: 360, inferenceMs: 10, aiFps: 100,
        } });
      }
      terminate() {}
    }
    Object.defineProperty(window, "Worker", { value: ScriptedWorker });
  });
  await page.goto("./");
  await expect(page).toHaveTitle(/Emotion Runner/);
  await page.getByRole("button", { name: "表情を練習・調整" }).click();
  const report = page.locator(".practice-report");
  for (const emotion of ["無表情", "怒り", "怒り"]) {
    if (emotion === "怒り") await page.evaluate(() => { document.body.dataset.attack = "true"; });
    await page.getByRole("button", { name: emotion + "を測定" }).click();
    await expect(report).toContainText("測定中");
    await expect(report).toContainText("測定完了");
  }
  await expect(report).toContainText("発動条件クリア 0 回");
  await expect(report).toContainText("眉の収縮 0.30");
  await expect(page.locator("vite-error-overlay")).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("recommendation.png"), fullPage: true });
  await page.getByRole("button", { name: /推奨値を適用/ }).click();
  await expect(page.locator(".calibration-panel")).toContainText("発動条件をクリア");
  await page.getByRole("button", { name: "この設定でゲーム開始" }).click();
  await expect(page.getByTestId("game-canvas")).toHaveAttribute("data-attacking", "true");
  await page.reload();
  await expect(page.getByLabel("使用するカメラ")).toHaveValue("");
  await page.getByRole("button", { name: "表情を練習・調整" }).click();
  await expect(page.locator(".practice-features")).toContainText("/ 0.30");
  await page.getByRole("button", { name: "感度を初期値に戻す" }).click();
  await expect(page.locator(".practice-features")).toContainText("/ 0.75");
  expect(errors).toEqual([]);
});
