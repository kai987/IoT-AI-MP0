// 撮影時刻から次の期限を計算 / 累加目标间隔以补偿摄像头帧间的舍入误差。
export class FrameSchedule {
  private due = -Infinity;

  reset(): void { this.due = -Infinity; }

  ready(now: number): boolean { return now + 0.01 >= this.due; }

  submitted(now: number, interval: number): void {
    // 長い停止後は追いつき処理をしない / 长时间阻塞后丢弃积压的时间。
    this.due = (now - this.due >= interval ? now : this.due) + interval;
  }
}

// 直近1秒の実測頻度 / 统计最近一秒的完成频率，首帧还没有间隔。
export class FrameRateMeter {
  private readonly times: number[] = [];

  reset(): void { this.times.length = 0; }

  observe(timestamp: number): number {
    const times = this.times;
    if (timestamp <= (times.at(-1) ?? -Infinity)) this.reset();
    times.push(timestamp);
    while (times.length > 2 && timestamp - times[1]! >= 1000) times.shift();
    return times.length < 2 ? 0 : (times.length - 1) * 1000 / (timestamp - times[0]!);
  }
}
