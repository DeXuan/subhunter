import { useState, type KeyboardEvent } from 'react';
import type { Subscription } from '../types';
import ConfidenceBadge from './ConfidenceBadge';
import SubscriptionCard from './SubscriptionCard';
import {
  cycleLabel,
  daysUntil,
  formatAmount,
  formatDate,
  subscriptionAnnualCost,
} from '../hooks/subscriptionUtils';
import styles from './SubscriptionTable.module.css';

interface SubscriptionTableProps {
  subscriptions: Subscription[];
  onRename: (id: string, name: string) => void;
  onToggleCancel: (id: string) => void;
  onDelete: (subscription: Subscription) => void;
  /** 打开完整编辑弹窗（可选，未传时不展示编辑按钮） */
  onEdit?: (subscription: Subscription) => void;
}

export default function SubscriptionTable({
  subscriptions,
  onRename,
  onToggleCancel,
  onDelete,
  onEdit,
}: SubscriptionTableProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const startEdit = (subscription: Subscription) => {
    setEditingId(subscription.id);
    setDraft(subscription.name);
  };

  const commit = (subscription: Subscription) => {
    const name = draft.trim();
    if (name && name !== subscription.name) onRename(subscription.id, name);
    setEditingId(null);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>, subscription: Subscription) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commit(subscription);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setEditingId(null);
    }
  };

  return (
    <>
      <h2 className="visuallyHidden">订阅列表</h2>
      <div className={styles.desktop}>
        <table className={styles.table}>
          <caption className="visuallyHidden">订阅台账列表</caption>
          <thead>
            <tr>
              <th scope="col">名称</th>
              <th scope="col">周期</th>
              <th scope="col">单次金额</th>
              <th scope="col">年化成本</th>
              <th scope="col">下次扣款</th>
              <th scope="col">置信度</th>
              <th scope="col">
                <span className="visuallyHidden">操作</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {subscriptions.map((subscription) => {
              const canceled = subscription.status === 'canceled';
              const days = daysUntil(subscription.nextChargeDate);
              const soon = !canceled && days !== null && days >= 0 && days <= 7;
              const editing = editingId === subscription.id;
              return (
                <tr key={subscription.id} className={canceled ? styles.rowCanceled : ''}>
                  <td className={styles.nameCell}>
                    {editing ? (
                      <input
                        autoFocus
                        className={styles.nameInput}
                        value={draft}
                        maxLength={50}
                        aria-label="编辑订阅名称"
                        onChange={(event) => setDraft(event.target.value)}
                        onKeyDown={(event) => handleKeyDown(event, subscription)}
                      />
                    ) : (
                      <>
                        <span className={styles.name}>
                          {subscription.name}
                          {canceled ? <span className={styles.canceledBadge}>已取消</span> : null}
                        </span>
                        <span className={styles.merchant}>{subscription.merchant}</span>
                      </>
                    )}
                  </td>
                  <td>{cycleLabel(subscription.cycle)}</td>
                  <td className={styles.num}>{formatAmount(subscription.amount)}</td>
                  <td className={`${styles.num} ${styles.annual}`}>
                    {formatAmount(subscriptionAnnualCost(subscription))}
                  </td>
                  <td className={styles.dateCell}>
                    {formatDate(subscription.nextChargeDate)}
                    {soon ? <span className={styles.soon}>即将扣款</span> : null}
                  </td>
                  <td>
                    <ConfidenceBadge confidence={subscription.confidence} />
                  </td>
                  <td>
                    <div className={styles.rowActions}>
                      {editing ? (
                        <>
                          <button
                            type="button"
                            className={`${styles.miniButton} ${styles.saveButton}`}
                            onClick={() => commit(subscription)}
                          >
                            保存
                          </button>
                          <button
                            type="button"
                            className={styles.miniButton}
                            onClick={() => setEditingId(null)}
                          >
                            取消
                          </button>
                        </>
                      ) : (
                        <>
                          {onEdit ? (
                            <button
                              type="button"
                              className={styles.miniButton}
                              onClick={() => onEdit(subscription)}
                            >
                              编辑
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className={styles.miniButton}
                            onClick={() => startEdit(subscription)}
                          >
                            改名
                          </button>
                          <button
                            type="button"
                            className={styles.miniButton}
                            onClick={() => onToggleCancel(subscription.id)}
                          >
                            {canceled ? '恢复' : '取消'}
                          </button>
                          <button
                            type="button"
                            className={`${styles.miniButton} ${styles.deleteButton}`}
                            onClick={() => onDelete(subscription)}
                          >
                            删除
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className={styles.mobile}>
        {subscriptions.map((subscription) => (
          <SubscriptionCard
            key={subscription.id}
            subscription={subscription}
            onRename={onRename}
            onToggleCancel={onToggleCancel}
            onDelete={onDelete}
            onEdit={onEdit}
          />
        ))}
      </div>
    </>
  );
}
