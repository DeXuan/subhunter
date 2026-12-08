import { useEffect, useMemo, useRef, useState } from 'react';
import ConfirmDialog from '../components/ConfirmDialog';
import { useToast } from '../components/toast-context';
import { useBudgets } from '../hooks/useBudgets';
import { useSubscriptions } from '../hooks/useSubscriptions';
import { useTheme, type ThemeMode } from '../hooks/useTheme';
import { PRESET_CATEGORIES } from '../lib/categories';
import { subscriptionsToCsv } from '../lib/storage/export';
import { downloadCsv } from '../lib/utils/download';
import { roundMoney } from '../lib/utils/money';
import styles from './SettingsPage.module.css';

const THEME_OPTIONS: ReadonlyArray<{ value: ThemeMode; label: string; hint: string }> = [
  { value: 'dark', label: '深色', hint: '默认，适合夜间使用' },
  { value: 'light', label: '浅色', hint: '明亮清爽' },
  { value: 'auto', label: '跟随系统', hint: '随设备外观自动切换' },
];

interface BudgetRowProps {
  category: string;
  budget: number;
  onCommit: (category: string, raw: string) => void;
}

/** 单行分类预算输入：失焦 / 回车时提交 */
function BudgetRow({ category, budget, onCommit }: BudgetRowProps) {
  const [value, setValue] = useState(budget > 0 ? String(budget) : '');

  useEffect(() => {
    setValue(budget > 0 ? String(budget) : '');
  }, [budget]);

  return (
    <li className={styles.budgetRow}>
      <span className={styles.budgetCategory}>{category}</span>
      <div className={styles.budgetInputWrap}>
        <span className={styles.budgetUnit} aria-hidden="true">
          ¥
        </span>
        <input
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          aria-label={`${category}月度预算`}
          placeholder="0 / 空 = 不设预算"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onBlur={() => onCommit(category, value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
        />
      </div>
    </li>
  );
}

export default function SettingsPage() {
  const { mode, setMode } = useTheme();
  const { subscriptions, exportToFile, importFromFile, clearSubscriptions, error } =
    useSubscriptions();
  const { budgets, setBudget, removeBudget } = useBudgets();
  const { showToast } = useToast();
  const importInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const budgetCategories = useMemo(() => {
    const seen = new Set<string>(PRESET_CATEGORIES);
    const extras: string[] = [];
    for (const subscription of subscriptions) {
      const category = subscription.category?.trim();
      if (category && !seen.has(category)) {
        seen.add(category);
        extras.push(category);
      }
    }
    return [...PRESET_CATEGORIES, ...extras];
  }, [subscriptions]);

  const handleBudgetCommit = (category: string, raw: string) => {
    const text = raw.trim();
    if (!text) {
      removeBudget(category);
      showToast(`已移除「${category}」预算`, 'info');
      return;
    }
    const amount = Number(text);
    if (!Number.isFinite(amount) || amount < 0) {
      showToast('预算金额需为不小于 0 的数字，留空可取消预算', 'error');
      return;
    }
    if (amount === 0) {
      removeBudget(category);
      showToast(`已移除「${category}」预算`, 'info');
      return;
    }
    setBudget(category, roundMoney(amount));
    showToast(`已保存「${category}」预算`, 'success');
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

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportToFile();
      showToast('已导出 JSON 备份', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导出失败', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    setImporting(true);
    try {
      const count = await importFromFile(file);
      showToast(`导入成功，当前共 ${count} 条订阅`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导入失败，请检查备份文件', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    try {
      await clearSubscriptions();
      showToast('已清空全部数据', 'success');
      setConfirmClear(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '清空失败', 'error');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="page">
      <header className="pageHeader">
        <div>
          <h1>设置</h1>
          <p>管理外观与数据。数据保存在本站数据库，本机保留缓存。</p>
        </div>
      </header>

      {error ? (
        <p className={styles.errorBanner} role="alert">
          本地数据读取异常：{error}
        </p>
      ) : null}

      <section className={styles.section} aria-labelledby="theme-title">
        <div className={styles.sectionHead}>
          <h2 id="theme-title">外观</h2>
          <p>选择你喜欢的界面主题。</p>
        </div>
        <fieldset className={styles.fieldset}>
          <legend className="visuallyHidden">主题</legend>
          <div className={styles.themeOptions}>
            {THEME_OPTIONS.map((option) => (
              <label key={option.value} className={styles.themeOption}>
                <input
                  type="radio"
                  name="theme"
                  value={option.value}
                  checked={mode === option.value}
                  onChange={() => setMode(option.value)}
                  className="visuallyHidden"
                />
                <span className={styles.themeCard}>
                  <span
                    className={styles.themePreview}
                    data-preview={option.value}
                    aria-hidden="true"
                  >
                    <span />
                    <span />
                  </span>
                  <strong>{option.label}</strong>
                  <small>{option.hint}</small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className={styles.section} aria-labelledby="budget-title">
        <div className={styles.sectionHead}>
          <h2 id="budget-title">预算设置</h2>
          <p>为每个分类设置月度预算，总览页会显示使用进度与超支提醒。0 或留空表示不设预算。</p>
        </div>
        <ul className={styles.budgetList}>
          {budgetCategories.map((category) => (
            <BudgetRow
              key={category}
              category={category}
              budget={budgets[category] ?? 0}
              onCommit={handleBudgetCommit}
            />
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="data-title">
        <div className={styles.sectionHead}>
          <div>
            <h2 id="data-title">数据管理</h2>
            <p>当前已保存 {subscriptions.length} 条订阅记录。</p>
          </div>
        </div>

        <div className={styles.dataRows}>
          <div className={styles.dataRow}>
            <div>
              <h3>导出数据</h3>
              <p>下载 JSON 备份，可在其他设备或浏览器恢复。</p>
            </div>
            <button
              type="button"
              className="btn btnSecondary"
              onClick={handleExport}
              disabled={exporting}
            >
              {exporting ? '导出中…' : '导出 JSON'}
            </button>
          </div>

          <div className={styles.dataRow}>
            <div>
              <h3>导出 CSV</h3>
              <p>导出为表格软件可直接打开的 CSV，包含分类、支付方式与备注。</p>
            </div>
            <button
              type="button"
              className="btn btnSecondary"
              onClick={handleExportCsv}
              disabled={subscriptions.length === 0}
            >
              导出 CSV
            </button>
          </div>

          <div className={styles.dataRow}>
            <div>
              <h3>导入数据</h3>
              <p>选择之前导出的 JSON 备份文件恢复台账。</p>
            </div>
            <button
              type="button"
              className="btn btnSecondary"
              onClick={() => importInputRef.current?.click()}
              disabled={importing}
            >
              {importing ? '导入中…' : '选择备份文件'}
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              className="visuallyHidden"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(event) => {
                void handleImportFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </div>

          <div className={`${styles.dataRow} ${styles.dangerRow}`}>
            <div>
              <h3>清空全部数据</h3>
              <p>删除本站数据库中保存的订阅台账及本机缓存，操作不可撤销。建议先导出备份。</p>
            </div>
            <button type="button" className="btn btnDanger" onClick={() => setConfirmClear(true)}>
              清空数据
            </button>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="privacy-title">
        <div className={styles.sectionHead}>
          <h2 id="privacy-title">存储说明</h2>
        </div>
        <ul className={styles.notes}>
          <li>订阅台账保存在本站 PostgreSQL（以匿名签名 Cookie 区分用户），本机 IndexedDB 仅作缓存。</li>
          <li>账单在浏览器本地解析，解析结果提交本站同源 API，不向任何第三方发送。</li>
          <li>清除浏览器站点数据不会删除云端台账；如需彻底删除，请使用上方「清空数据」。</li>
        </ul>
      </section>

      <ConfirmDialog
        open={confirmClear}
        title="确定清空全部数据？"
        description="这会删除所有已保存的订阅记录，且无法恢复。建议先导出 JSON 备份。"
        confirmLabel="确认清空"
        danger
        busy={clearing}
        onConfirm={handleClear}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
