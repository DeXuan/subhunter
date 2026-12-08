import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AnnotationImport from '../components/calibration/AnnotationImport';
import AnnotationSection from '../components/calibration/AnnotationSection';
import BacktestPanel from '../components/calibration/BacktestPanel';
import BillImportPanel from '../components/calibration/BillImportPanel';
import ThresholdSliders from '../components/calibration/ThresholdSliders';
import type { CalibrationThresholds } from '../components/calibration/ThresholdSliders';
import { useToast } from '../components/toast-context';
import { useAnnotations } from '../hooks/useAnnotations';
import { useFileImport } from '../hooks/useFileImport';
import { analyzeTransactions } from '../lib/analysis';
import {
  buildAnnotationList,
  type Annotation,
  type AnnotationSet,
} from '../lib/calibration/annotate';
import { formatConfusionMatrix, runBacktest } from '../lib/calibration/backtest';
import { DEFAULT_CALIBRATION } from '../lib/csv/calibration';
import styles from './CalibrationPage.module.css';

const DEFAULTS = DEFAULT_CALIBRATION.confidenceThresholds;
function downloadText(text: string, filename: string): void {
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 校准工作台：导入真实账单 → 人工标注 → 回测 → 调参 */
export default function CalibrationPage() {
  const importer = useFileImport();
  const { annotationSet, setAnnotations, setActual, importSet } = useAnnotations();
  const { showToast } = useToast();
  const [thresholds, setThresholds] = useState<CalibrationThresholds>({
    high: DEFAULTS.high,
    confirm: DEFAULTS.confirm,
  });
  const [importError, setImportError] = useState<string | null>(null);

  const transactions = importer.parsed?.transactions;
  const analysis = useMemo(
    () => (transactions && transactions.length > 0 ? analyzeTransactions(transactions) : null),
    [transactions],
  );
  const candidates = useMemo(
    () => (analysis && transactions ? buildAnnotationList(analysis, transactions) : []),
    [analysis, transactions],
  );

  // 当前账单候选 + 已保存标注（按商户合并）
  const rows = useMemo<Annotation[]>(() => {
    const saved = new Map((annotationSet?.annotations ?? []).map((item) => [item.merchant, item]));
    const base = candidates.length > 0 ? candidates : (annotationSet?.annotations ?? []);
    return base.map((row) => {
      const stored = saved.get(row.merchant);
      return {
        ...row,
        actual: stored?.actual ?? row.actual,
        labeled: stored?.labeled ?? (candidates.length > 0 ? false : true),
      };
    });
  }, [annotationSet, candidates]);

  const labeledRows = useMemo(() => rows.filter((row) => row.labeled === true), [rows]);
  const corrections = labeledRows.filter((row) => row.actual !== row.predicted).length;
  const metrics = useMemo(
    () => runBacktest(labeledRows, { confidenceThresholds: thresholds }),
    [labeledRows, thresholds],
  );

  const startWithFile = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (files.length > 1) showToast('一次只能校准一份账单，已选择第一个文件', 'info');
    void importer.startImport(file);
  };

  const handleMark = (merchant: string, actual: boolean) => {
    const covered =
      annotationSet !== null &&
      rows.every((row) => annotationSet.annotations.some((item) => item.merchant === row.merchant));
    if (covered) {
      setActual(merchant, actual);
      return;
    }
    const next = rows.map((row) => {
      if (row.merchant !== merchant) return row;
      if (row.labeled === true && row.actual === actual) {
        return { ...row, actual: row.predicted, labeled: false };
      }
      return { ...row, actual, labeled: true };
    });
    setAnnotations({
      version: 1,
      createdAt: annotationSet?.createdAt ?? new Date().toISOString(),
      source: annotationSet?.source ?? importer.parsed?.source ?? 'manual',
      annotations: next,
    });
  };
  const handleExport = () => {
    if (rows.length === 0) {
      showToast('没有可导出的标注，请先导入账单', 'info');
      return;
    }
    const payload: AnnotationSet = {
      version: 1,
      createdAt: annotationSet?.createdAt ?? new Date().toISOString(),
      source: annotationSet?.source ?? importer.parsed?.source ?? 'manual',
      annotations: rows,
    };
    const text = JSON.stringify(payload, null, 2);
    const date = new Date().toISOString().slice(0, 10);
    downloadText(text, `subhunter-annotations-${date}.json`);
    showToast('已导出标注集 JSON', 'success');
  };
  const handleImport = (text: string) => {
    try {
      importSet(text);
      setImportError(null);
      showToast('已导入标注集，标注已应用', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : '标注集导入失败';
      setImportError(message);
      showToast(message, 'error');
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatConfusionMatrix(metrics));
      showToast('已复制混淆矩阵', 'success');
    } catch {
      showToast('复制失败，请手动选择文本', 'error');
    }
  };

  return (
    <div className="page">
      <header className="pageHeader">
        <div>
          <h1>校准工作台</h1>
          <p>导入真实账单 → 人工标注 → 回测 → 调参，用你自己的账单验证识别准确率。</p>
        </div>
        <Link to="/import" className="btn btnSecondary">
          去导入订阅
        </Link>
      </header>

      <BillImportPanel
        stage={importer.stage}
        isBusy={importer.isBusy}
        error={importer.error}
        source={importer.parsed?.source ?? null}
        transactionCount={transactions?.length ?? 0}
        candidateCount={candidates.length}
        onFiles={startWithFile}
        onReset={importer.reset}
      />

      <AnnotationSection
        rows={rows}
        labeledCount={labeledRows.length}
        corrections={corrections}
        onMark={handleMark}
        onExport={handleExport}
      />

      <section className={styles.section} aria-labelledby="backtest-title">
        <div className={styles.sectionHead}>
          <h2 id="backtest-title">
            <span className={styles.sectionIndex}>2</span>回测结果
          </h2>
          <p>用已标注记录对比算法预测，得到混淆矩阵与准确率指标。</p>
        </div>
        <BacktestPanel
          metrics={metrics}
          labeledCount={labeledRows.length}
          onCopy={() => void handleCopy()}
        />
      </section>

      <section className={styles.section} aria-labelledby="params-title">
        <div className={styles.sectionHead}>
          <h2 id="params-title">
            <span className={styles.sectionIndex}>3</span>参数调节
          </h2>
          <p>拖动阈值实时观察指标变化。当前参数只作用于本次回测，不会改动台账与账单识别结果。</p>
        </div>
        <ThresholdSliders
          thresholds={thresholds}
          labeledCount={labeledRows.length}
          metrics={metrics}
          onChange={setThresholds}
        />
      </section>

      <section className={styles.section} aria-labelledby="import-title">
        <div className={styles.sectionHead}>
          <h2 id="import-title">
            <span className={styles.sectionIndex}>4</span>导入已有标注集
          </h2>
          <p>粘贴或选择之前导出的 JSON，继续上次的标注与回测。</p>
        </div>
        <AnnotationImport error={importError} onImport={handleImport} />
      </section>

      <p className={styles.storageNote}>
        标注集保存在当前浏览器 localStorage（key:
        subhunter_annotations_v1），清除浏览器数据会一并删除。
      </p>
    </div>
  );
}
