import styles from './ConfidenceBadge.module.css';

interface ConfidenceBadgeProps {
  confidence: number;
  showPercent?: boolean;
  className?: string;
}

type Level = 'high' | 'medium' | 'low';

const LEVEL_LABELS: Record<Level, string> = {
  high: '高置信',
  medium: '待确认',
  low: '低置信',
};

function confidenceLevel(confidence: number): Level {
  if (confidence >= 0.75) return 'high';
  if (confidence >= 0.55) return 'medium';
  return 'low';
}

/** 订阅识别置信度徽章 */
export default function ConfidenceBadge({
  confidence,
  showPercent = true,
  className,
}: ConfidenceBadgeProps) {
  const safe = Math.min(1, Math.max(0, Number.isFinite(confidence) ? confidence : 0));
  const level = confidenceLevel(safe);
  const percent = Math.round(safe * 100);
  return (
    <span
      className={`${styles.badge} ${className ?? ''}`}
      data-level={level}
      title={`置信度 ${percent}%`}
      aria-label={`置信度 ${percent}%，${LEVEL_LABELS[level]}`}
    >
      <span className={styles.dot} aria-hidden="true" />
      {LEVEL_LABELS[level]}
      {showPercent ? <span className={styles.percent}>{percent}%</span> : null}
    </span>
  );
}
