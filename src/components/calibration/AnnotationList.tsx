import type { Annotation } from '../../lib/calibration/annotate';
import { formatAmount, formatDate } from '../../hooks/subscriptionUtils';
import styles from '../../pages/CalibrationPage.module.css';

/** 金额序列最多展示的笔数 */
const MAX_AMOUNTS = 6;

interface AnnotationListProps {
  rows: readonly Annotation[];
  onMark: (merchant: string, actual: boolean) => void;
}

/** 待标注清单：每行两个互斥按钮，再次点击可取消 */
export default function AnnotationList({ rows, onMark }: AnnotationListProps) {
  if (rows.length === 0) {
    return (
      <p className={styles.emptyNote}>
        还没有待标注的商户。先在上方导入一份真实账单；若账单里没有周期性扣款，可换一份时间跨度更长的账单。
      </p>
    );
  }

  return (
    <ul className={styles.annotationList}>
      {rows.map((row, index) => {
        const yesActive = row.labeled === true && row.actual;
        const noActive = row.labeled === true && !row.actual;
        const visibleAmounts = row.amounts.slice(-MAX_AMOUNTS);
        return (
          <li key={`${row.merchant}-${index}`} className={styles.annotationRow}>
            <div className={styles.rowTop}>
              <strong className={styles.rowMerchant}>{row.merchant}</strong>
              <span className={styles.rowConfidence} title="算法综合置信度">
                {Math.round(row.confidence * 100)}%
              </span>
              <span className={row.predicted ? styles.predYes : styles.predNo}>
                {row.predicted ? '预测：订阅' : '预测：非订阅'}
              </span>
            </div>

            <div className={styles.rowAmounts}>
              {visibleAmounts.length === 0 ? (
                <span className={styles.amountEmpty}>无金额记录</span>
              ) : (
                visibleAmounts.map((amount, amountIndex) => (
                  <span key={amountIndex} className={styles.amountChip}>
                    {formatAmount(amount)}
                  </span>
                ))
              )}
              {row.amounts.length > MAX_AMOUNTS ? (
                <span className={styles.moreAmounts}>+{row.amounts.length - MAX_AMOUNTS} 笔</span>
              ) : null}
            </div>

            <div className={styles.rowFoot}>
              <span className={styles.rowDate}>最近扣款 {formatDate(row.lastDate)}</span>
              <div className={styles.markGroup} role="group" aria-label={`标注 ${row.merchant}`}>
                <button
                  type="button"
                  className={`${styles.markButton} ${yesActive ? styles.markYes : ''}`}
                  aria-pressed={yesActive}
                  onClick={() => onMark(row.merchant, true)}
                >
                  确实是订阅
                </button>
                <button
                  type="button"
                  className={`${styles.markButton} ${noActive ? styles.markNo : ''}`}
                  aria-pressed={noActive}
                  onClick={() => onMark(row.merchant, false)}
                >
                  不是订阅
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
