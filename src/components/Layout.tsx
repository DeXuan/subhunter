import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useTheme } from '../hooks/useTheme';
import { ToastProvider } from './Toast';
import styles from './Layout.module.css';

type IconName =
  | 'home'
  | 'dashboard'
  | 'import'
  | 'ledger'
  | 'calibration'
  | 'calendar'
  | 'settings'
  | 'about';

const NAV_ITEMS: ReadonlyArray<{ to: string; label: string; icon: IconName; end?: boolean }> = [
  { to: '/', label: '首页', icon: 'home', end: true },
  { to: '/dashboard', label: '总览', icon: 'dashboard' },
  { to: '/import', label: '导入账单', icon: 'import' },
  { to: '/ledger', label: '订阅台账', icon: 'ledger' },
  { to: '/calibration', label: '校准工作台', icon: 'calibration' },
  { to: '/calendar', label: '续费日历', icon: 'calendar' },
  { to: '/settings', label: '设置', icon: 'settings' },
  { to: '/about', label: '关于', icon: 'about' },
];

const ICON_PATHS: Record<IconName, string> = {
  home: 'M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5',
  dashboard: 'M4 19V11M10 19V5M16 19v-5M22 19H2',
  import: 'M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
  ledger: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  calibration: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 5v6M8 13v6',
  calendar: 'M3 5h18v16H3zM8 3v4M16 3v4M3 10h18',
  settings:
    'M12 8.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4ZM12 2.5v2.2M12 19.3v2.2M4.3 4.3l1.6 1.6M18.1 18.1l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.3 19.7l1.6-1.6M18.1 5.9l1.6-1.6',
  about: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 11v5M12 8h.01',
};

const SUN_PATH =
  'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6';
const MOON_PATH = 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z';

function NavIcon({ name }: { name: IconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

/** 应用外壳：顶栏 + 侧栏 + 内容区 */
export default function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const { resolvedTheme, toggleTheme } = useTheme();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  return (
    <ToastProvider>
      <a className="skipLink" href="#main-content">
        跳到主要内容
      </a>
      <div className={styles.app}>
        <header className={styles.topbar}>
          <div className={styles.brandRow}>
            <button
              type="button"
              className={styles.menuButton}
              aria-label={menuOpen ? '关闭菜单' : '打开菜单'}
              aria-expanded={menuOpen}
              aria-controls="app-sidebar"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
              </svg>
            </button>
            <NavLink to="/" className={styles.brand} aria-label="订阅猎人首页">
              <span className={styles.mark} aria-hidden="true">
                S
              </span>
              <span className={styles.brandText}>
                <strong>订阅猎人</strong>
                <small>SubHunter</small>
              </span>
            </NavLink>
          </div>

          <div className={styles.topActions}>
            <span className={styles.privacyPill}>
              <span className={styles.privacyDot} aria-hidden="true" />
              本地处理
            </span>
            <button
              type="button"
              className={styles.themeButton}
              onClick={toggleTheme}
              aria-label={`切换到${resolvedTheme === 'dark' ? '浅色' : '深色'}主题`}
              title={`切换到${resolvedTheme === 'dark' ? '浅色' : '深色'}主题`}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                aria-hidden="true"
              >
                <path
                  d={resolvedTheme === 'dark' ? SUN_PATH : MOON_PATH}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </header>

        <div className={styles.body}>
          {menuOpen ? (
            <button
              type="button"
              className={styles.backdrop}
              aria-label="关闭菜单"
              tabIndex={-1}
              onClick={() => setMenuOpen(false)}
            />
          ) : null}

          <aside
            id="app-sidebar"
            className={`${styles.sidebar} ${menuOpen ? styles.sidebarOpen : ''}`}
            aria-label="主导航"
          >
            <nav className={styles.nav}>
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `${styles.navItem} ${isActive ? styles.active : ''}`}
                  onClick={() => setMenuOpen(false)}
                >
                  <span className={styles.navIcon}>
                    <NavIcon name={item.icon} />
                  </span>
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className={styles.sidebarFoot}>
              <p>所有数据只保存在本浏览器</p>
              <span>v0.1.0</span>
            </div>
          </aside>

          <main id="main-content" className={styles.main} tabIndex={-1}>
            <div className={styles.content}>
              <Outlet />
            </div>
            <footer className={styles.footer}>订阅猎人 · 本地优先的个人订阅审计工具</footer>
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
