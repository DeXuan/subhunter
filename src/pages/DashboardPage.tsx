import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../components/EmptyState';
import { useBudgets } from '../hooks/useBudgets';
import { useSubscriptions } from '../hooks/useSubscriptions';
import { cycleLabel, formatAmount, formatDate } from '../hooks/subscriptionUtils';
import {
  annualEquivalent,
  categoryTotals,
  summarize,
  topExpenses,
  upcomingCharges,
} from '../lib/stats';
import styles from './DashboardPage.module.css';

export default function DashboardPage() {
  const { subscriptions, loading, error } = useSubscriptions();
  const { budgets } = useBudgets();

  const summary = useMemo(() => summarize(subscriptions), [subscriptions]);
  const categories = useMemo(() => categoryTotals(subscriptions), [subscriptions]);
  const topList = useMemo(() => topExpenses(subscriptions, 5), [subscriptions]);
  const timeline = useMemo(() => upcomingCharges(subscriptions, 30), [subscriptions]);
  const upcoming7 = useMemo(() => upcomingCharges(subscriptions, 7), [subscriptions]);
  const upcoming7Amount = upcoming7.reduce((sum, item) => sum + item.subscription.amount, 0);

  return (
    <div className="page">
      <header className="pageHeader">
        <div>
          <h1>总览</h1>
          <p>月度 / 年度支出、分类占比与即将到来的扣款，一屏看清。</p>
        </div>
        <Link to="/ledger" className="btn btnSecondary">
          查看台账
        </Link>
      </header>

      {error ? (
        <p className={styles.errorBanner} role="alert">
          读取本地台账失败：{error}
        </p>
      ) : null}

      {loading ? (
        <div className={styles.loading} role="status">
          <span className="spinner" aria-hidden="true" />
          正在统计本地订阅…
        </div>
      ) : subscriptions.length === 0 ? (
        <EmptyState
          title="还没有订阅数据"
          description="导入一份账单 CSV，这里会自动汇总月度支出、分类占比与预算进度。"
          action={
            <Link to="/import" className="btn btnPrimary">
              去导入账单
            </Link>
          }
        />
      ) : (
        <>
          <section className={styles.kpis} aria-label="订阅支出概览">
            <div className={`${styles.kpiCard} ${styles.accentCard}`}>
              <span className={styles.kpiLabel}>月度支出</span>
              <strong className={styles.kpiValue}>{formatAmount(summary.monthlyTotal)}</strong>
              <span className={styles.kpiHint}>按年化成本折算，不含已取消</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>年度支出</span>
              <strong className={styles.kpiValue}>{formatAmount(summary.annualTotal)}</strong>
              <span className={styles.kpiHint}>进行中订阅的年化合计</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>活跃订阅</span>
              <strong className={styles.kpiValue}>
                {summary.activeCount}
                <small> 个</small>
              </strong>
              <span className={styles.kpiHint}>已排除标记取消的订阅</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>未来 7 天待扣</span>
              <strong className={styles.kpiValue}>{formatAmount(upcoming7Amount)}</strong>
              <span className={styles.kpiHint}>{summary.upcoming7} 笔即将扣款</span>
            </div>
          </section>

          <div className={styles.grid}>
            <section className={styles.panel} aria-labelledby="category-title">
              <div className={styles.panelHead}>
                <h2 id="category-title">分类占比</h2>
                <p>按月度支出 · 降序</p>
              </div>
              {categories.length === 0 ? (
                <p className={styles.mutedLine}>还没有进行中的订阅，暂无分类数据。</p>
              ) : (
                <ul className={styles.categoryList}>
                  {categories.map((item) => {
                    const budget = budgets[item.category] ?? 0;
                    const usedPercent =
                      budget > 0 ? Math.round((item.monthly / budget) * 1000) / 10 : 0;
                    const over = budget > 0 && item.monthly > budget;
                    return (
                      <li key={item.category} className={styles.categoryItem}>
                        <div className={styles.categoryHead}>
                          <span className={styles.categoryName}>{item.category}</span>
                          <span className={styles.categoryMeta}>
                            {formatAmount(item.monthly)} · {item.percent}%
                          </span>
                        </div>
                        <div className={styles.track}>
                          <span
                            className={styles.fill}
                            style={{ width: `${Math.min(100, item.percent)}%` }}
                          />
                        </div>
                        {budget > 0 ? (
                          <div className={styles.budgetBlock}>
                            <div className={styles.budgetMeta}>
                              <span>预算 {formatAmount(budget)}</span>
                              <span className={over ? styles.overText : styles.usedText}>
                                已用 {usedPercent}%
                              </span>
                              {over ? <span className={styles.overBadge}>超支</span> : null}
                            </div>
                            <div
                              className={styles.budgetTrack}
                              role="img"
                              aria-label={`${item.category}预算进度 ${usedPercent}%${
                                over ? '（超支）' : ''
                              }`}
                            >
                              <span
                                className={over ? styles.budgetFillOver : styles.budgetFill}
                                style={{ width: `${Math.min(100, usedPercent)}%` }}
                              />
                            </div>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className={styles.panel} aria-labelledby="top-title">
              <div className={styles.panelHead}>
                <h2 id="top-title">最贵的 5 个订阅</h2>
                <p>按年化成本排序</p>
              </div>
              {topList.length === 0 ? (
                <p className={styles.mutedLine}>还没有进行中的订阅。</p>
              ) : (
                <ol className={styles.topList}>
                  {topList.map((subscription, index) => (
                    <li key={subscription.id}>
                      <span className={styles.rank} aria-hidden="true">
                        {index + 1}
                      </span>
                      <span className={styles.topMain}>
                        <span className={styles.topName}>{subscription.name}</span>
                        <span className={styles.topCycle}>{cycleLabel(subscription.cycle)}</span>
                      </span>
                      <strong className={styles.topAnnual}>
                        {formatAmount(annualEquivalent(subscription))}
                      </strong>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          <section className={styles.panel} aria-labelledby="upcoming-title">
            <div className={styles.panelHead}>
              <h2 id="upcoming-title">未来 30 天扣款</h2>
              <p>共 {timeline.length} 笔</p>
            </div>
            {timeline.length === 0 ? (
              <p className={styles.mutedLine}>未来 30 天没有已知的扣款计划。</p>
            ) : (
              <ol className={styles.timeline}>
                {timeline.map((item) => (
                  <li key={item.subscription.id} className={styles.timelineItem}>
                    <time className={styles.timelineDate} dateTime={item.date}>
                      {formatDate(item.date)}
                    </time>
                    <span className={styles.timelineName}>{item.subscription.name}</span>
                    <span className={styles.timelineDays}>
                      {item.daysLeft === 0 ? '今天扣款' : `${item.daysLeft} 天后`}
                    </span>
                    <span className={styles.timelineAmount}>
                      {formatAmount(item.subscription.amount)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      )}
    </div>
  );
}