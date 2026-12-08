import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import SubscriptionTable from '../components/SubscriptionTable';
import EmptyState from '../components/EmptyState';
import ConfirmDialog from '../components/ConfirmDialog';
import EditSubscriptionDialog from '../components/EditSubscriptionDialog';
import { useToast } from '../components/toast-context';
import { useSubscriptions } from '../hooks/useSubscriptions';
import { cycleLabel, formatAmount, subscriptionAnnualCost } from '../hooks/subscriptionUtils';
import { subscriptionsToCsv } from '../lib/storage/export';
import { downloadCsv } from '../lib/utils/download';
import type { BillingCycle, Subscription } from '../types';
import styles from './LedgerPage.module.css';

type CycleFilter = 'all' | BillingCycle;
type SortOrder = 'annual-desc' | 'annual-asc' | 'name';

const CYCLE_OPTIONS: ReadonlyArray<{ value: CycleFilter; label: string }> = [
  { value: 'all', label: '全部周期' },
  { value: 'weekly', label: '每周' },
  { value: 'monthly', label: '每月' },
  { value: 'quarterly', label: '每季度' },
  { value: 'semiannual', label: '每半年' },
  { value: 'yearly', label: '每年' },
];

export default function LedgerPage() {
  const { subscriptions, loading, error, updateSubscription, removeSubscription, exportToFile } =
    useSubscriptions();
  const { showToast } = useToast();
  const [cycleFilter, setCycleFilter] = useState<CycleFilter>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('annual-desc');
  const [deleteTarget, setDeleteTarget] = useState<Subscription | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [editTarget, setEditTarget] = useState<Subscription | null>(null);

  const stats = useMemo(() => {
    const active = subscriptions.filter((sub) => sub.status !== 'canceled');
    const annual = active.reduce((sum, sub) => sum + subscriptionAnnualCost(sub), 0);
    return {
      activeCount: active.length,
      totalCount: subscriptions.length,
      annual,
      monthly: annual / 12,
    };
  }, [subscriptions]);

  const visible = useMemo(() => {
    const filtered =
      cycleFilter === 'all'
        ? subscriptions
        : subscriptions.filter((sub) => sub.cycle === cycleFilter);
    return [...filtered].sort((a, b) => {
      if (sortOrder === 'name') return a.name.localeCompare(b.name, 'zh-CN');
      const diff = subscriptionAnnualCost(a) - subscriptionAnnualCost(b);
      return sortOrder === 'annual-desc' ? -diff : diff;
    });
  }, [subscriptions, cycleFilter, sortOrder]);

  const handleRename = async (id: string, name: string) => {
    try {
      await updateSubscription(id, { name });
      showToast('已更新订阅名称', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '更新失败', 'error');
    }
  };

  const handleToggleCancel = async (id: string) => {
    const target = subscriptions.find((sub) => sub.id === id);
    if (!target) return;
    const nextCanceled = target.status !== 'canceled';
    try {
      await updateSubscription(id, { status: nextCanceled ? 'canceled' : 'active' });
      showToast(nextCanceled ? '已标记取消，不再计入统计' : '已恢复订阅', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '操作失败', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await removeSubscription(deleteTarget.id);
      showToast('已删除订阅', 'success');
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '删除失败', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async () => {
    if (subscriptions.length === 0) {
      showToast('台账为空，暂无可导出数据', 'info');
      return;
    }
    try {
      await exportToFile();
      showToast('已导出 JSON 备份', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导出失败', 'error');
    }
  };

  const handleExportCsv = () => {
    if (subscriptions.length === 0) {
      showToast('台账为空，暂无可导出数据', 'info');
      return;
    }
    const date = new Date().toISOString().slice(0, 10);
    downloadCsv(`subhunter-subscriptions-${date}.csv`, subscriptionsToCsv(subscriptions));
    showToast('已导出 CSV', 'success');
  };

  const handleSaveEdit = async (id: string, patch: Partial<Subscription>) => {
    await updateSubscription(id, patch);
    showToast('已保存', 'success');
    setEditTarget(null);
  };

  return (
    <div className="page">
      <header className="pageHeader">
        <div>
          <h1>订阅台账</h1>
          <p>所有识别出的订阅都在这里，可随时编辑、标记取消或删除。</p>
        </div>
        <div className={styles.headerActions}>
          <Link to="/calibration" className="btn btnSecondary">
            去校准识别准确率 →
          </Link>
          <Link to="/import" className="btn btnSecondary">
            导入账单
          </Link>
          <button type="button" className="btn btnSecondary" onClick={handleExportCsv}>
            导出 CSV
          </button>
          <button type="button" className="btn btnPrimary" onClick={handleExport}>
            导出 JSON
          </button>
        </div>
      </header>

      <section className={styles.stats} aria-label="订阅统计">
        <div className={styles.statCard}>
          <span className={styles.statLabel}>进行中订阅</span>
          <strong className={styles.statValue}>
            {stats.activeCount}
            <small> 个</small>
          </strong>
          <span className={styles.statHint}>共 {stats.totalCount} 条记录</span>
        </div>
        <div className={`${styles.statCard} ${styles.accentCard}`}>
          <span className={styles.statLabel}>年化总支出</span>
          <strong className={styles.statValue}>{formatAmount(stats.annual)}</strong>
          <span className={styles.statHint}>仅统计进行中的订阅</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>月均支出</span>
          <strong className={styles.statValue}>{formatAmount(stats.monthly)}</strong>
          <span className={styles.statHint}>按年化成本折算</span>
        </div>
      </section>

      {error ? (
        <p className={styles.errorBanner} role="alert">
          读取本地台账失败：{error}
        </p>
      ) : null}

      <div className={styles.toolbar}>
        <div className={styles.filters}>
          <label className={styles.filter}>
            <span>周期</span>
            <select
              value={cycleFilter}
              onChange={(event) => setCycleFilter(event.target.value as CycleFilter)}
            >
              {CYCLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.filter}>
            <span>排序</span>
            <select
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value as SortOrder)}
            >
              <option value="annual-desc">年化：高 → 低</option>
              <option value="annual-asc">年化：低 → 高</option>
              <option value="name">名称 A → Z</option>
            </select>
          </label>
        </div>
        <span className={styles.resultCount}>
          显示 {visible.length} / {subscriptions.length} 条
        </span>
      </div>

      {loading ? (
        <div className={styles.loading} role="status">
          <span className="spinner" aria-hidden="true" />
          正在读取本地台账…
        </div>
      ) : subscriptions.length === 0 ? (
        <EmptyState
          title="台账还是空的"
          description="导入一份支付宝或微信账单 CSV，就能自动生成你的订阅台账。"
          action={
            <Link to="/import" className="btn btnPrimary">
              去导入账单
            </Link>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          title="没有符合筛选条件的订阅"
          description={`当前筛选：${cycleFilter === 'all' ? '全部周期' : cycleLabel(cycleFilter)}`}
          action={
            <button
              type="button"
              className="btn btnSecondary"
              onClick={() => setCycleFilter('all')}
            >
              清除筛选
            </button>
          }
        />
      ) : (
        <SubscriptionTable
          subscriptions={visible}
          onRename={handleRename}
          onToggleCancel={handleToggleCancel}
          onDelete={setDeleteTarget}
          onEdit={setEditTarget}
        />
      )}

      <p className={styles.storageNote}>
        台账数据保存在当前浏览器的本地存储中，清除浏览器数据会一并删除。
      </p>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="删除这个订阅？"
        description={
          deleteTarget ? `「${deleteTarget.name}」将从台账中移除，此操作不可撤销。` : undefined
        }
        confirmLabel="删除"
        danger
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <EditSubscriptionDialog
        open={editTarget !== null}
        subscription={editTarget}
        onSave={handleSaveEdit}
        onCancel={() => setEditTarget(null)}
      />
    </div>
  );
}
