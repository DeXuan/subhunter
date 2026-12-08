import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import UploadZone from '../components/UploadZone';
import ConfidenceBadge from '../components/ConfidenceBadge';
import EmptyState from '../components/EmptyState';
import { useToast } from '../components/toast-context';
import { IMPORT_STAGES, useFileImport } from '../hooks/useFileImport';
import { useSubscriptions } from '../hooks/useSubscriptions';
import {
  cycleLabel,
  formatAmount,
  formatDate,
  subscriptionAnnualCost,
} from '../hooks/subscriptionUtils';
import type { BillSource, Subscription } from '../types';
import styles from './ImportPage.module.css';

const HIGH_CONFIDENCE = 0.75;

const SOURCE_LABELS: Record<BillSource, string> = {
  alipay: '支付宝',
  wechat: '微信',
  'bank-credit': '银行信用卡',
  'bank-debit': '银行储蓄卡',
  'cmb-credit': '招商银行信用卡',
  'icbc-debit': '工商银行储蓄卡',
  'ccb-credit': '建设银行信用卡',
};

export default function ImportPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const importer = useFileImport();
  const { addSubscriptions } = useSubscriptions();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [fileName, setFileName] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (importer.stage !== 'done') return;
    const high = importer.subscriptions.filter((sub) => sub.confidence >= HIGH_CONFIDENCE);
    setSelected(new Set(high.map((sub) => sub.id)));
  }, [importer.stage, importer.subscriptions]);

  const { high, pending } = useMemo(() => {
    return {
      high: importer.subscriptions.filter((sub) => sub.confidence >= HIGH_CONFIDENCE),
      pending: importer.subscriptions.filter((sub) => sub.confidence < HIGH_CONFIDENCE),
    };
  }, [importer.subscriptions]);

  const selectedList = importer.subscriptions.filter((sub) => selected.has(sub.id));
  const selectedAnnual = selectedList.reduce((sum, sub) => sum + subscriptionAnnualCost(sub), 0);
  const stageIndex = IMPORT_STAGES.findIndex((item) => item.key === importer.stage);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const startWithFile = (files: File[]) => {
    if (files.length > 1) showToast('一次只能解析一个账单，已选择第一个文件', 'info');
    const file = files[0];
    if (!file) return;
    setFileName(file.name);
    void importer.startImport(file);
  };

  const handleSave = async () => {
    if (selectedList.length === 0) {
      showToast('请至少勾选一个订阅', 'error');
      return;
    }
    setSaving(true);
    try {
      const added = await addSubscriptions(selectedList);
      showToast(
        added > 0 ? `已保存 ${added} 个订阅到台账` : '这些订阅已在台账中',
        added > 0 ? 'success' : 'info',
      );
      navigate('/ledger');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '保存失败，请稍后重试', 'error');
    } finally {
      setSaving(false);
    }
  };

  const renderRow = (subscription: Subscription) => (
    <label key={subscription.id} className={styles.resultRow}>
      <input
        type="checkbox"
        className={styles.checkbox}
        checked={selected.has(subscription.id)}
        onChange={() => toggle(subscription.id)}
      />
      <span className={styles.rowMain}>
        <span className={styles.rowName}>{subscription.name}</span>
        <span className={styles.rowMerchant}>{subscription.merchant}</span>
      </span>
      <span className={styles.rowMeta}>
        {cycleLabel(subscription.cycle)} · {formatAmount(subscription.amount)}
      </span>
      <span className={styles.rowNext}>下次 {formatDate(subscription.nextChargeDate)}</span>
      <ConfidenceBadge confidence={subscription.confidence} />
    </label>
  );

  return (
    <div className="page">
      <header className="pageHeader">
        <div>
          <h1>导入账单</h1>
          <p>上传支付宝、微信或银行导出的 CSV，自动识别其中的周期性扣款。</p>
        </div>
      </header>

      {importer.stage === 'idle' ? (
        <section className={styles.uploadPanel} aria-label="上传账单">
          <UploadZone onFiles={startWithFile} disabled={importer.isBusy} />
          <div className={styles.tips}>
            <h2>如何导出账单？</h2>
            <ol>
              <li>支付宝：我的 → 账单 → 右上角「…」→ 开具交易流水证明 → 导出 CSV。</li>
              <li>微信：我 → 服务 → 钱包 → 账单 → 常见问题 → 下载账单 → 用于个人对账。</li>
              <li>建议导出最近 6–12 个月的账单，更容易识别出完整周期。</li>
            </ol>
            <p>账单在你的浏览器内解析，解析结果仅提交本站数据服务（PostgreSQL），不向第三方发送。</p>
          </div>
        </section>
      ) : null}

      {importer.isBusy ? (
        <section className={styles.progressCard} aria-live="polite">
          <span className={styles.bigSpinner} aria-hidden="true" />
          <h2>正在解析账单…</h2>
          <p className={styles.fileName}>{fileName}</p>
          <ol className={styles.stageList}>
            {IMPORT_STAGES.map((item, index) => {
              const state =
                index < stageIndex ? 'done' : index === stageIndex ? 'active' : 'waiting';
              return (
                <li key={item.key} data-state={state}>
                  <span className={styles.stageDot} aria-hidden="true">
                    {state === 'done' ? '✓' : index + 1}
                  </span>
                  <span className={styles.stageText}>
                    <strong>{item.label}</strong>
                    <small>{item.hint}</small>
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      {importer.stage === 'error' ? (
        <section className={styles.errorCard} role="alert">
          <span className={styles.errorIcon} aria-hidden="true">
            !
          </span>
          <h2>解析失败</h2>
          <p>{importer.error ?? '请确认文件来自支付宝或微信账单导出。'}</p>
          <button type="button" className="btn btnPrimary" onClick={importer.reset}>
            重新选择文件
          </button>
        </section>
      ) : null}

      {importer.stage === 'done' ? (
        <>
          <section className={styles.summary} aria-label="解析结果概览">
            <div className={styles.summaryItem}>
              <span>识别到交易</span>
              <strong>
                {importer.parsed?.transactions.length ?? 0}
                <small> 笔</small>
              </strong>
            </div>
            <div className={styles.summaryItem}>
              <span>疑似订阅</span>
              <strong>
                {importer.subscriptions.length}
                <small> 个</small>
              </strong>
            </div>
            <div className={styles.summaryItem}>
              <span>待确认</span>
              <strong className={styles.warnText}>
                {pending.length}
                <small> 个</small>
              </strong>
            </div>
            <div className={styles.summaryItem}>
              <span>账单来源</span>
              <strong className={styles.sourceText}>
                {importer.parsed ? SOURCE_LABELS[importer.parsed.source] : '—'}
              </strong>
            </div>
          </section>

          {importer.parsed && importer.parsed.warnings.length > 0 ? (
            <details className={styles.warnings}>
              <summary>解析提示（{importer.parsed.warnings.length}）</summary>
              <ul>
                {importer.parsed.warnings.map((warning, index) => (
                  <li key={`${index}-${warning}`}>{warning}</li>
                ))}
              </ul>
            </details>
          ) : null}

          {importer.subscriptions.length === 0 ? (
            <EmptyState
              title="没有识别到疑似订阅"
              description="可能是账单区间太短，或这笔账单中没有周期性扣款。试试导出更长时间的账单。"
              action={
                <button type="button" className="btn btnPrimary" onClick={importer.reset}>
                  换一个文件
                </button>
              }
            />
          ) : (
            <>
              <section className={styles.resultSection} aria-labelledby="high-title">
                <div className={styles.sectionHead}>
                  <h2 id="high-title">
                    高置信 <span className={styles.count}>{high.length}</span>
                  </h2>
                  {high.length > 0 ? (
                    <button
                      type="button"
                      className={styles.linkButton}
                      onClick={() => setSelected(new Set(high.map((sub) => sub.id)))}
                    >
                      全选高置信
                    </button>
                  ) : null}
                </div>
                {high.length > 0 ? (
                  <div className={styles.resultList}>{high.map(renderRow)}</div>
                ) : (
                  <p className={styles.emptyLine}>没有高置信订阅，请在下方确认待确认项。</p>
                )}
              </section>

              <section className={styles.resultSection} aria-labelledby="pending-title">
                <div className={styles.sectionHead}>
                  <h2 id="pending-title">
                    待确认 <span className={styles.count}>{pending.length}</span>
                  </h2>
                  <p className={styles.sectionHint}>勾选后才会加入台账</p>
                </div>
                {pending.length > 0 ? (
                  <div className={styles.resultList}>{pending.map(renderRow)}</div>
                ) : (
                  <p className={styles.emptyLine}>没有需要人工确认的订阅。</p>
                )}
              </section>

              <div className={styles.actionBar}>
                <div className={styles.selectionInfo}>
                  已选择 <strong>{selectedList.length}</strong> 个 · 年化新增{' '}
                  <strong>{formatAmount(selectedAnnual)}</strong>
                </div>
                <div className={styles.actionButtons}>
                  <button type="button" className="btn btnSecondary" onClick={importer.reset}>
                    重新选择文件
                  </button>
                  <button
                    type="button"
                    className="btn btnPrimary"
                    onClick={handleSave}
                    disabled={saving || selectedList.length === 0}
                  >
                    {saving ? '保存中…' : '保存到台账'}
                  </button>
                </div>
              </div>
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
