import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { createPortal } from 'react-dom';
import type { BillingCycle, Subscription, SubscriptionStatus } from '../types';
import {
  PAYMENT_METHODS,
  PRESET_CATEGORIES,
  isPaymentMethod,
  isPresetCategory,
} from '../lib/categories';
import { roundMoney } from '../lib/utils/money';
import styles from './EditSubscriptionDialog.module.css';

const CYCLE_OPTIONS: ReadonlyArray<{ value: BillingCycle; label: string }> = [
  { value: 'weekly', label: '每周' },
  { value: 'monthly', label: '每月' },
  { value: 'quarterly', label: '每季度' },
  { value: 'semiannual', label: '每半年' },
  { value: 'yearly', label: '每年' },
];

interface FormState {
  name: string;
  amount: string;
  cycle: BillingCycle;
  nextChargeDate: string;
  status: SubscriptionStatus;
  category: string;
  paymentMethod: string;
  notes: string;
}

interface FormErrors {
  name?: string;
  amount?: string;
  notes?: string;
}

interface EditSubscriptionDialogProps {
  open: boolean;
  subscription: Subscription | null;
  onSave: (id: string, patch: Partial<Subscription>) => Promise<void>;
  onCancel: () => void;
}

/** 把 ISO 日期裁剪成 date 输入框需要的 YYYY-MM-DD */
function toDateValue(value?: string): string {
  return value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : '';
}

/** 由订阅生成表单初始值 */
function createForm(subscription: Subscription | null): FormState {
  return {
    name: subscription?.name ?? '',
    amount: subscription ? String(subscription.amount) : '',
    cycle: subscription?.cycle ?? 'monthly',
    nextChargeDate: toDateValue(subscription?.nextChargeDate),
    status: subscription?.status === 'canceled' ? 'canceled' : 'active',
    category: subscription?.category ?? '',
    paymentMethod: subscription?.paymentMethod ?? '',
    notes: subscription?.notes ?? '',
  };
}

/** 表单校验，返回字段错误 */
function validate(form: FormState): FormErrors {
  const errors: FormErrors = {};
  const name = form.name.trim();
  if (!name) {
    errors.name = '请输入订阅名称';
  } else if (name.length > 50) {
    errors.name = '名称不能超过 50 个字符';
  }

  const amountText = form.amount.trim();
  if (!amountText) {
    errors.amount = '请输入金额';
  } else {
    const amount = Number(amountText);
    if (!Number.isFinite(amount) || amount <= 0) errors.amount = '金额必须是大于 0 的数字';
  }

  if (form.notes.length > 200) errors.notes = '备注不能超过 200 个字符';
  return errors;
}

/** 由表单生成提交给 updateSubscription 的 patch */
function buildPatch(form: FormState): Partial<Subscription> {
  return {
    name: form.name.trim(),
    amount: roundMoney(Number(form.amount)),
    cycle: form.cycle,
    nextChargeDate: form.nextChargeDate || undefined,
    status: form.status,
    category: form.category || undefined,
    paymentMethod: form.paymentMethod || undefined,
    notes: form.notes.trim() || undefined,
    updatedAt: new Date().toISOString(),
  };
}

/** 订阅编辑弹窗：可访问的模态框，校验失败时保持打开 */
export default function EditSubscriptionDialog({
  open,
  subscription,
  onSave,
  onCancel,
}: EditSubscriptionDialogProps) {
  const formId = useId();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<FormState>(() => createForm(subscription));
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const initialForm = useMemo(() => createForm(subscription), [subscription]);
  const categoryOptions = useMemo(() => {
    const current = subscription?.category?.trim();
    return current && !isPresetCategory(current)
      ? [...PRESET_CATEGORIES, current]
      : [...PRESET_CATEGORIES];
  }, [subscription]);
  const paymentOptions = useMemo(() => {
    const current = subscription?.paymentMethod?.trim();
    return current && !isPaymentMethod(current) ? [...PAYMENT_METHODS, current] : [...PAYMENT_METHODS];
  }, [subscription]);

  // 打开或切换目标订阅时重置表单
  useEffect(() => {
    if (!open) return;
    setForm(initialForm);
    setErrors({});
    setSubmitError(null);
    setSaving(false);
    const timer = window.setTimeout(() => nameRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open, initialForm]);

  // 背景滚动锁定 + 关闭后恢复焦点
  useEffect(() => {
    if (!open) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open]);

  // Esc 关闭 + Tab 焦点锁定
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
        return;
      }
      if (event.key !== 'Tab') return;
      const nodes = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!nodes || nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open || !subscription) return null;

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validate(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    setSubmitError(null);
    try {
      await onSave(subscription.id, buildPatch(form));
    } catch (error) {
      setSubmitError(error instanceof Error && error.message ? error.message : '保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className={styles.overlay}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className={styles.head}>
          <h2 id={titleId} className={styles.title}>
            编辑订阅
          </h2>
          <p className={styles.subtitle}>修改后立即保存到当前浏览器的本地台账。</p>
        </header>

        <form className={styles.form} noValidate onSubmit={handleSubmit}>
          <div className={styles.row}>
            <label className={styles.field}>
              <span>名称</span>
              <input
                ref={nameRef}
                type="text"
                value={form.name}
                maxLength={50}
                aria-required="true"
                aria-invalid={Boolean(errors.name)}
                aria-describedby={`${formId}-name-error`}
                onChange={(event) => setField('name', event.target.value)}
              />
              {errors.name ? (
                <em id={`${formId}-name-error`} className={styles.error}>
                  {errors.name}
                </em>
              ) : null}
            </label>

            <label className={styles.field}>
              <span>金额（元）</span>
              <input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.amount}
                aria-required="true"
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={`${formId}-amount-error`}
                onChange={(event) => setField('amount', event.target.value)}
              />
              {errors.amount ? (
                <em id={`${formId}-amount-error`} className={styles.error}>
                  {errors.amount}
                </em>
              ) : null}
            </label>
          </div>

          <div className={styles.row}>
            <label className={styles.field}>
              <span>扣款周期</span>
              <select
                value={form.cycle}
                onChange={(event) => setField('cycle', event.target.value as BillingCycle)}
              >
                {CYCLE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              <span>下次扣款日期</span>
              <input
                type="date"
                value={form.nextChargeDate}
                onChange={(event) => setField('nextChargeDate', event.target.value)}
              />
            </label>
          </div>

          <div className={styles.row}>
            <label className={styles.field}>
              <span>状态</span>
              <select
                value={form.status}
                onChange={(event) => setField('status', event.target.value as SubscriptionStatus)}
              >
                <option value="active">进行中</option>
                <option value="canceled">已取消</option>
              </select>
            </label>

            <label className={styles.field}>
              <span>分类</span>
              <select
                value={form.category}
                onChange={(event) => setField('category', event.target.value)}
              >
                <option value="">未分类（按「其他」统计）</option>
                {categoryOptions.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className={styles.field}>
            <span>支付方式</span>
            <select
              value={form.paymentMethod}
              onChange={(event) => setField('paymentMethod', event.target.value)}
            >
              <option value="">未填写</option>
              {paymentOptions.map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            <span>
              备注 <small className={styles.counter}>{form.notes.length}/200</small>
            </span>
            <textarea
              value={form.notes}
              maxLength={200}
              rows={3}
              aria-invalid={Boolean(errors.notes)}
              aria-describedby={`${formId}-notes-error`}
              onChange={(event) => setField('notes', event.target.value)}
            />
            {errors.notes ? (
              <em id={`${formId}-notes-error`} className={styles.error}>
                {errors.notes}
              </em>
            ) : null}
          </label>

          {submitError ? (
            <p className={styles.submitError} role="alert">
              {submitError}
            </p>
          ) : null}

          <div className={styles.actions}>
            <button type="button" className="btn btnSecondary" onClick={onCancel} disabled={saving}>
              取消
            </button>
            <button type="submit" className="btn btnPrimary" disabled={saving}>
              {saving ? '保存中…' : '保存'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}