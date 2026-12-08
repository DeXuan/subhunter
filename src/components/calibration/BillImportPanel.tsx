import UploadZone from '../UploadZone';
import type { ImportStage } from '../../hooks/useFileImport';
import styles from '../../pages/CalibrationPage.module.css';

const SOURCE_LABELS: Readonly<Record<string, string>> = {
  alipay: '支付宝',
  wechat: '微信',
  'bank-credit': '银行信用卡',
  'bank-debit': '银行储蓄卡',
  'cmb-credit': '招商银行信用卡',
  'icbc-debit': '工商银行储蓄卡',
  'ccb-credit': '建设银行信用卡',
};

interface BillImportPanelProps {
  stage: ImportStage;
  isBusy: boolean;
  error: string | null;
  source: string | null;
  transactionCount: number;
  candidateCount: number;
  onFiles: (files: File[]) => void;
  onReset: () => void;
}

/** 校准工作流第 0 步：导入一份真实账单 */
export default function BillImportPanel({
  stage,
  isBusy,
  error,
  source,
  transactionCount,
  candidateCount,
  onFiles,
  onReset,
}: BillImportPanelProps) {
  return (
    <section className={styles.introPanel} aria-labelledby="bill-import-title">
      <div className={styles.sectionHead}>
        <h2 id="bill-import-title">
          <span className={styles.prepBadge}>准备</span>导入真实账单
        </h2>
        <p>选一份你确认真实的账单 CSV，算法的识别结果会展开成下方待标注清单。</p>
      </div>

      {error ? (
        <p className={styles.errorBanner} role="alert">
          解析失败：{error}
        </p>
      ) : null}

      {stage === 'done' ? (
        <div className={styles.billSummary}>
          <div className={styles.billStat}>
            <span>账单来源</span>
            <strong>{SOURCE_LABELS[source ?? ''] ?? source ?? '—'}</strong>
          </div>
          <div className={styles.billStat}>
            <span>交易笔数</span>
            <strong>{transactionCount}</strong>
          </div>
          <div className={styles.billStat}>
            <span>待标注候选</span>
            <strong>{candidateCount}</strong>
          </div>
          <button type="button" className="btn btnSecondary btnSm" onClick={onReset}>
            换一份账单
          </button>
        </div>
      ) : isBusy ? (
        <div className={styles.busyRow} role="status">
          <span className="spinner" aria-hidden="true" />
          正在本地解析账单…
        </div>
      ) : (
        <UploadZone onFiles={onFiles} disabled={isBusy} />
      )}
    </section>
  );
}
