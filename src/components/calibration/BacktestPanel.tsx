import type { BacktestMetrics } from '../../lib/calibration/backtest';
import styles from '../../pages/CalibrationPage.module.css';

const BAND_LABELS: Readonly<Record<string, string>> = {
  high: '高置信（score ≥ high）',
  pending: '待确认（confirm ≤ score < high）',
  excluded: '排除（score < confirm）',
};

/** 比例转百分比文本 */
function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

interface BacktestPanelProps {
  metrics: BacktestMetrics;
  labeledCount: number;
  onCopy: () => void;
}

/** 回测结果：混淆矩阵 + 三个指标卡 + 分档表 */
export default function BacktestPanel({ metrics, labeledCount, onCopy }: BacktestPanelProps) {
  if (labeledCount === 0) {
    return (
      <p className={styles.emptyNote}>
        还没有已标注的记录。在上方清单里至少标注一条「确实是订阅 / 不是订阅」，回测结果会实时出现。
      </p>
    );
  }

  return (
    <>
      <div className={styles.metricCards}>
        <div className={styles.metricCard}>
          <span className={styles.metricLabel}>Precision</span>
          <strong className={styles.metricValue}>{percent(metrics.precision)}</strong>
          <span className={styles.metricHint}>查准率 · 预测为订阅中有多少是真的</span>
        </div>
        <div className={styles.metricCard}>
          <span className={styles.metricLabel}>Recall</span>
          <strong className={styles.metricValue}>{percent(metrics.recall)}</strong>
          <span className={styles.metricHint}>查全率 · 真实订阅中有多少被识别</span>
        </div>
        <div className={styles.metricCard}>
          <span className={styles.metricLabel}>F1</span>
          <strong className={styles.metricValue}>{percent(metrics.f1)}</strong>
          <span className={styles.metricHint}>Precision 与 Recall 的调和平均</span>
        </div>
      </div>

      <div className={styles.matrixBlock}>
        <div className={styles.matrixGrid} aria-label="混淆矩阵">
          <div className={styles.matrixCell} data-kind="tp">
            <span>TP · 真阳性</span>
            <strong>{metrics.truePositive}</strong>
          </div>
          <div className={styles.matrixCell} data-kind="fp">
            <span>FP · 假阳性（误报）</span>
            <strong>{metrics.falsePositive}</strong>
          </div>
          <div className={styles.matrixCell} data-kind="fn">
            <span>FN · 假阴性（漏报）</span>
            <strong>{metrics.falseNegative}</strong>
          </div>
          <div className={styles.matrixCell} data-kind="tn">
            <span>TN · 真阴性</span>
            <strong>{metrics.trueNegative}</strong>
          </div>
        </div>
        <div className={styles.matrixActions}>
          <p className={styles.matrixHint}>
            基于 {labeledCount} 条已标注记录 · 行 = 算法预测，列 = 人工标注
          </p>
          <button type="button" className="btn btnSecondary btnSm" onClick={onCopy}>
            复制混淆矩阵
          </button>
        </div>
      </div>

      <table className={styles.bandTable}>
        <caption className="visuallyHidden">按置信度分档的回测指标</caption>
        <thead>
          <tr>
            <th scope="col">置信度分档</th>
            <th scope="col">条数</th>
            <th scope="col">Precision</th>
            <th scope="col">Recall 贡献</th>
          </tr>
        </thead>
        <tbody>
          {metrics.byConfidence.map((band) => (
            <tr key={band.band}>
              <th scope="row">{BAND_LABELS[band.band] ?? band.band}</th>
              <td>{band.count}</td>
              <td>{band.count > 0 ? percent(band.precision) : '—'}</td>
              <td>{band.count > 0 ? percent(band.recall) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.footnote}>
        分档 Recall 表示该档贡献的真阳性占全部真实订阅的比例，三档之和等于总 Recall。
      </p>
    </>
  );
}
