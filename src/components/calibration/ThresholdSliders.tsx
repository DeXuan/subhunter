import type { BacktestMetrics } from '../../lib/calibration/backtest';
import { DEFAULT_CALIBRATION } from '../../lib/csv/calibration';
import styles from '../../pages/CalibrationPage.module.css';

/** 阈值组合 */
export interface CalibrationThresholds {
  high: number;
  confirm: number;
}

interface ThresholdSlidersProps {
  thresholds: CalibrationThresholds;
  labeledCount: number;
  metrics: BacktestMetrics;
  onChange: (next: CalibrationThresholds) => void;
}

/** 比例转百分比文本 */
function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

/** 保留两位小数 */
function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

const DEFAULTS = DEFAULT_CALIBRATION.confidenceThresholds;

/** 参数调节：两个阈值滑块 + 实时指标 */
export default function ThresholdSliders({
  thresholds,
  labeledCount,
  metrics,
  onChange,
}: ThresholdSlidersProps) {
  const { high, confirm } = thresholds;
  const isDefault = high === DEFAULTS.high && confirm === DEFAULTS.confirm;

  const changeHigh = (value: number) => {
    const next = round2(value);
    onChange({
      high: next,
      confirm: Math.min(confirm, Math.max(0.3, round2(next - 0.01))),
    });
  };

  const changeConfirm = (value: number) => {
    const next = round2(value);
    onChange({
      confirm: next,
      high: Math.max(high, Math.min(0.95, round2(next + 0.01))),
    });
  };

  return (
    <>
      <div className={styles.sliderRow}>
        <div className={styles.sliderHead}>
          <label htmlFor="calibration-high">高置信阈值 high</label>
          <output htmlFor="calibration-high">{high.toFixed(2)}</output>
        </div>
        <input
          id="calibration-high"
          type="range"
          min={0.5}
          max={0.95}
          step={0.01}
          value={high}
          onChange={(event) => changeHigh(Number(event.target.value))}
          aria-describedby="calibration-high-hint"
        />
        <p id="calibration-high-hint" className={styles.sliderHint}>
          score ≥ high 记入高置信档；只影响分档统计，不改变总体预测。
        </p>
      </div>

      <div className={styles.sliderRow}>
        <div className={styles.sliderHead}>
          <label htmlFor="calibration-confirm">确认阈值 confirm</label>
          <output htmlFor="calibration-confirm">{confirm.toFixed(2)}</output>
        </div>
        <input
          id="calibration-confirm"
          type="range"
          min={0.3}
          max={0.9}
          step={0.01}
          value={confirm}
          onChange={(event) => changeConfirm(Number(event.target.value))}
          aria-describedby="calibration-confirm-hint"
        />
        <p id="calibration-confirm-hint" className={styles.sliderHint}>
          score ≥ confirm 才判定为订阅；调低会提高 Recall，同时可能引入误报。
        </p>
      </div>

      <div className={styles.liveMetrics} aria-live="polite">
        {labeledCount > 0 ? (
          <>
            当前参数：Precision <strong>{percent(metrics.precision)}</strong> · Recall{' '}
            <strong>{percent(metrics.recall)}</strong> · F1 <strong>{percent(metrics.f1)}</strong>
          </>
        ) : (
          '完成至少一条标注后，这里会实时显示调参效果。'
        )}
      </div>

      <button
        type="button"
        className="btn btnGhost btnSm"
        onClick={() => onChange({ ...DEFAULTS })}
        disabled={isDefault}
      >
        恢复默认（{DEFAULTS.high.toFixed(2)} / {DEFAULTS.confirm.toFixed(2)}）
      </button>
    </>
  );
}
