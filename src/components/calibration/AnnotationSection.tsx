import AnnotationList from './AnnotationList';
import type { Annotation } from '../../lib/calibration/annotate';
import styles from '../../pages/CalibrationPage.module.css';

interface AnnotationSectionProps {
  rows: readonly Annotation[];
  labeledCount: number;
  corrections: number;
  onMark: (merchant: string, actual: boolean) => void;
  onExport: () => void;
}

/** 区域 1：标注清单 + 统计 + 导出 */
export default function AnnotationSection({
  rows,
  labeledCount,
  corrections,
  onMark,
  onExport,
}: AnnotationSectionProps) {
  return (
    <section className={styles.section} aria-labelledby="annotation-title">
      <div className={styles.sectionHead}>
        <h2 id="annotation-title">
          <span className={styles.sectionIndex}>1</span>人工标注
        </h2>
        <p>「预测」来自当前算法。逐条核对并点选真实结果；再点一次同一个按钮可取消标注。</p>
      </div>
      <div className={styles.annotationToolbar}>
        <div className={styles.annotationStats} role="group" aria-label="标注进度">
          <span className={styles.statPill}>
            已标注 <strong>{labeledCount}</strong> / {rows.length}
          </span>
          <span className={styles.statPill}>
            人工修正 <strong>{corrections}</strong> 条
          </span>
        </div>
        <button
          type="button"
          className="btn btnSecondary btnSm"
          onClick={onExport}
          disabled={rows.length === 0}
        >
          导出标注集 JSON
        </button>
      </div>
      <AnnotationList rows={rows} onMark={onMark} />
    </section>
  );
}
