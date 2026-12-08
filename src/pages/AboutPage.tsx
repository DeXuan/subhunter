import { Link } from 'react-router-dom';
import styles from './AboutPage.module.css';

const PRIVACY_POINTS = [
  {
    title: '数据仅本站可见',
    text: '账单在浏览器内解析，解析结果保存于本站 PostgreSQL，不向任何第三方发送。',
  },
  {
    title: '仅同源请求',
    text: '应用没有第三方统计 SDK 或外部字体，只调用本站同源数据接口。',
  },
  {
    title: '开源可审计',
    text: '代码公开可查，任何人都能确认隐私承诺是否属实，也可以自行部署到自己的服务器。',
  },
  {
    title: '随时可删除',
    text: '所有订阅记录都保存在当前浏览器，可在设置页一键导出或彻底清空。',
  },
];

const USAGE_STEPS = [
  '在支付宝、微信或银行 App 中导出最近 6–12 个月的账单 CSV。',
  '进入「导入账单」，把 CSV 拖入上传区或点击选择文件。',
  '核对高置信与待确认订阅，勾选后保存到台账。',
  '在台账中改名、标记取消或删除；在续费日历中查看即将扣款的项目。',
];

export default function AboutPage() {
  return (
    <div className="page">
      <header className="pageHeader">
        <div>
          <h1>关于</h1>
          <p>了解订阅猎人的隐私承诺与使用方式。</p>
        </div>
      </header>

      <section className={styles.hero}>
        <span className={styles.mark} aria-hidden="true">
          S
        </span>
        <div className={styles.heroText}>
          <h2>订阅猎人 SubHunter</h2>
          <p>本地优先的订阅支出审计工具</p>
          <div className={styles.metaRow}>
            <span className={styles.version}>v0.1.0</span>
            <span>更新于 2026-12-08</span>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="privacy-title">
        <div className={styles.sectionHead}>
          <h2 id="privacy-title">隐私说明</h2>
          <p>我们的原则很简单：你的账单只属于你。</p>
        </div>
        <div className={styles.privacyGrid}>
          {PRIVACY_POINTS.map((point) => (
            <article key={point.title} className={styles.privacyCard}>
              <span className={styles.checkIcon} aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <h3>{point.title}</h3>
              <p>{point.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="usage-title">
        <div className={styles.sectionHead}>
          <h2 id="usage-title">使用说明</h2>
          <p>四步完成第一次订阅审计。</p>
        </div>
        <ol className={styles.steps}>
          {USAGE_STEPS.map((step, index) => (
            <li key={step}>
              <span className={styles.stepNo} aria-hidden="true">
                {index + 1}
              </span>
              <p>{step}</p>
            </li>
          ))}
        </ol>
        <div className={styles.cta}>
          <Link to="/import" className="btn btnPrimary">
            开始导入
          </Link>
          <Link to="/settings" className="btn btnSecondary">
            数据设置
          </Link>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="tech-title">
        <div className={styles.sectionHead}>
          <h2 id="tech-title">技术说明</h2>
        </div>
        <p className={styles.techText}>
          订阅猎人基于 React 18、TypeScript 与 Vite 构建，是纯静态单页应用。CSV
          解析与订阅识别均在本地完成，结果保存于本站数据服务（PostgreSQL），不向第三方发送。若识别结果有误，可在台账中手动编辑、标记取消或删除。
        </p>
        <p className={styles.disclaimer}>本工具仅用于个人账单整理，不构成任何财务或投资建议。</p>
      </section>

      <p className={styles.footer}>订阅猎人 v0.1.0 · 数据永不离开你的浏览器</p>
    </div>
  );
}
