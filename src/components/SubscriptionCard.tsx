import { useState, type KeyboardEvent } from 'react';
import type { Subscription } from '../types';
import ConfidenceBadge from './ConfidenceBadge';
import {
  cycleLabel,
  daysUntil,
  formatAmount,
  formatDate,
  subscriptionAnnualCost,
} from '../hooks/subscriptionUtils';
import styles from './SubscriptionCard.module.css';

interface SubscriptionCardProps {
  subscription: Subscription;
  onRename: (id: string, name: string) => void;
  onToggleCancel: (id: string) => void;
  onDelete: (subscription: Subscription) => void;
  /** 打开完整编辑弹窗（可选，未传时不展示编辑按钮） */
  onEdit?: (subscription: Subscription) => void;
}

export default function SubscriptionCard({
  subscription,
  onRename,
  onToggleCancel,
  onDelete,
  onEdit,
}: SubscriptionCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(subscription.name);
  const canceled = subscription.status === 'canceled';
  const days = daysUntil(subscription.nextChargeDate);
  const soon = !canceled && days !== null && days >= 0 && days <= 7;

  const startEdit = () => {
    setDraft(subscription.name);
    setEditing(true);
  };

  const commit = () => {
    const name = draft.trim();
    if (name && name !== subscription.name) onRename(subscription.id, name);
    setEditing(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setEditing(false);
    }
  };

  return (
    <article
      className={`${styles.card} ${canceled ? styles.canceled : ''}`}
      aria-label={`订阅：${subscription.name}${canceled ? '（已取消）' : ''}`}
    >
      <div className={styles.head}>
        <div className={styles.nameWrap}>
          {editing ? (
            <input
              autoFocus
              className={styles.nameInput}
              value={draft}
              maxLength={50}
              aria-label="编辑订阅名称"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
            />
          ) : (
            <h3 className={styles.name}>{subscription.name}</h3>
          )}
          <p className={styles.merchant}>{subscription.merchant}</p>
        </div>
        <ConfidenceBadge confidence={subscription.confidence} />
      </div>

      <dl className={styles.meta}>
        <div>
          <dt>周期</dt>
          <dd>{cycleLabel(subscription.cycle)}</dd>
        </div>
        <div>
          <dt>单次金额</dt>
          <dd>{formatAmount(subscription.amount)}</dd>
        </div>
        <div>
          <dt>年化成本</dt>
          <dd className={styles.annual}>{formatAmount(subscriptionAnnualCost(subscription))}</dd>
        </div>
        <div>
          <dt>下次扣款</dt>
          <dd>
            {formatDate(subscription.nextChargeDate)}
            {soon ? (
              <span className={styles.soon}>{days === 0 ? '今天扣款' : `${days} 天后`}</span>
            ) : null}
          </dd>
        </div>
      </dl>

      {canceled ? <p className={styles.canceledTag}>已标记取消 · 不再计入统计</p> : null}

      <div className={styles.actions}>
        {editing ? (
          <>
            <button
              type="button"
              className={`${styles.action} ${styles.primaryAction}`}
              onClick={commit}
            >
              保存
            </button>
            <button type="button" className={styles.action} onClick={() => setEditing(false)}>
              取消
            </button>
          </>
        ) : (
          <>
            {onEdit ? (
              <button type="button" className={styles.action} onClick={() => onEdit(subscription)}>
                编辑
              </button>
            ) : null}
            <button type="button" className={styles.action} onClick={startEdit}>
              改名
            </button>
            <button
              type="button"
              className={styles.action}
              onClick={() => onToggleCancel(subscription.id)}
            >
              {canceled ? '恢复订阅' : '标记取消'}
            </button>
            <button
              type="button"
              className={`${styles.action} ${styles.dangerAction}`}
              onClick={() => onDelete(subscription)}
            >
              删除
            </button>
          </>
        )}
      </div>
    </article>
  );
}
