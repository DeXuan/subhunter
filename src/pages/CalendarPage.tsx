import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../components/EmptyState';
import { useSubscriptions } from '../hooks/useSubscriptions';
import {
  cycleLabel,
  daysUntil,
  formatAmount,
  monthKey,
  monthLabel,
  parseDate,
} from '../hooks/subscriptionUtils';
import type { Subscription } from '../types';
import styles from './CalendarPage.module.css';

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

interface MonthGroup {
  key: string;
  label: string;
  isCurrent: boolean;
  items: Subscription[];
  total: number;
}

export default function CalendarPage() {
  const { subscriptions, loading } = useSubscriptions();

  const { groups, currentTotal, dueSoonCount, activeCount } = useMemo(() => {
    const today = new Date();
    const currentKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    const active = subscriptions.filter(
      (sub) => sub.status !== 'canceled' && Boolean(sub.nextChargeDate),
    );

    const buckets = new Map<string, Subscription[]>();
    for (const sub of active) {
      const key = monthKey(sub.nextChargeDate);
      if (!key || key < currentKey) continue;
      const list = buckets.get(key) ?? [];
      list.push(sub);
      buckets.set(key, list);
    }

    const monthGroups: MonthGroup[] = [...buckets.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, items]) => {
        const sorted = [...items].sort((a, b) =>
          String(a.nextChargeDate).localeCompare(String(b.nextChargeDate)),
        );
        return {
          key,
          label: monthLabel(key),
          isCurrent: key === currentKey,
          items: sorted,
          total: sorted.reduce((sum, sub) => sum + sub.amount, 0),
        };
      });

    const current = monthGroups.find((group) => group.key === currentKey);
    const soon = active.filter((sub) => {
      const days = daysUntil(sub.nextChargeDate);
      return days !== null && days >= 0 && days <= 7;
    });

    return {
      groups: monthGroups,
      currentTotal: current?.total ?? 0,
      dueSoonCount: soon.length,
      activeCount: active.length,
    };
  }, [subscriptions]);

  return (
    <div className="page">
      <header className="pageHeader">
        <div>
          <h1>续费日历</h1>
          <p>按月份查看即将到期的订阅，提前做好预算与取舍。</p>
        </div>
        <Link to="/ledger" className="btn btnSecondary">
          返回台账
        </Link>
      </header>

      <section className={styles.summary} aria-label="本月概览">
        <div className={styles.summaryCard}>
          <span>本月预计扣款</span>
          <strong>{formatAmount(currentTotal)}</strong>
        </div>
        <div className={styles.summaryCard}>
          <span>7 天内即将扣款</span>
          <strong className={styles.warnText}>{dueSoonCount} 笔</strong>
        </div>
        <div className={styles.summaryCard}>
          <span>进行中的订阅</span>
          <strong>{activeCount} 个</strong>
        </div>
      </section>

      {loading ? (
        <div className={styles.loading} role="status">
          <span className="spinner" aria-hidden="true" />
          正在加载续费日历…
        </div>
      ) : groups.length === 0 ? (
        <EmptyState
          title="还没有可展示的续费计划"
          description="导入账单并保存订阅后，这里会按月份列出每一次即将到来的扣款。"
          action={
            <Link to="/import" className="btn btnPrimary">
              去导入账单
            </Link>
          }
        />
      ) : (
        <div className={styles.months}>
          {groups.map((group) => (
            <section
              key={group.key}
              className={styles.month}
              aria-labelledby={`month-${group.key}`}
            >
              <header className={styles.monthHead}>
                <h2 id={`month-${group.key}`}>
                  {group.label}
                  {group.isCurrent ? <span className={styles.currentTag}>本月</span> : null}
                </h2>
                <p>
                  {group.items.length} 笔 · 合计 {formatAmount(group.total)}
                </p>
              </header>
              <ul className={styles.items}>
                {group.items.map((subscription) => {
                  const days = daysUntil(subscription.nextChargeDate);
                  const soon = days !== null && days >= 0 && days <= 7;
                  const date = parseDate(subscription.nextChargeDate);
                  return (
                    <li
                      key={subscription.id}
                      className={`${styles.item} ${soon ? styles.soonItem : ''}`}
                    >
                      <time className={styles.dateBadge} dateTime={subscription.nextChargeDate}>
                        <strong>{date ? date.getDate() : '—'}</strong>
                        <span>{date ? WEEKDAYS[date.getDay()] : ''}</span>
                      </time>
                      <div className={styles.itemMain}>
                        <span className={styles.name}>{subscription.name}</span>
                        <span className={styles.cycle}>{cycleLabel(subscription.cycle)}</span>
                      </div>
                      <span className={styles.amount}>{formatAmount(subscription.amount)}</span>
                      {soon ? (
                        <span className={styles.soonBadge}>
                          {days === 0 ? '今天扣款' : `${days} 天后`}
                        </span>
                      ) : (
                        <span className={styles.soonPlaceholder} aria-hidden="true" />
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
