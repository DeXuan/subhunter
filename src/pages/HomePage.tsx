import { Link } from 'react-router-dom';
import styles from './HomePage.module.css';

const STEPS = [
  {
    no: '01',
    title: '导出账单',
    description: '打开支付宝、微信或银行 App，导出最近 6–12 个月的账单 CSV。',
  },
  {
    no: '02',
    title: '拖入解析',
    description: '把 CSV 拖进页面，自动识别编码、商户与周期性扣款。',
  },
  {
    no: '03',
    title: '看年化成本',
    description: '一眼看清每个订阅一年要花多少钱，以及下次扣款时间。',
  },
];

export default function HomePage() {
  return (
    <div className={styles.home}>
      <section className={styles.hero}>
        <div className={styles.heroContent}>
          <span className={styles.eyebrow}>
            <span className={styles.eyebrowDot} aria-hidden="true" />
            本地优先 · 零上传
          </span>
          <h1 className={styles.title}>订阅猎人</h1>
          <p className={styles.subtitle}>30 秒找出你所有自动续费</p>
          <p className={styles.lead}>
            导入支付宝 / 微信 / 银行账单 CSV（8 种格式），自动识别周期性扣款，年化成本与续费日历一目了然。
            不用手动记账，不用注册账号。
          </p>
          <div className={styles.cta}>
            <Link to="/import" className="btn btnPrimary">
              开始导入
            </Link>
            <Link to="/ledger" className="btn btnSecondary">
              查看台账
            </Link>
          </div>
          <ul className={styles.trust}>
            <li>全程本地处理</li>
            <li>无需注册登录</li>
            <li>随时导出数据</li>
          </ul>
        </div>

        <div className={styles.heroVisual} aria-hidden="true">
          <div className={styles.mockCard}>
            <div className={styles.mockHead}>
              <span>年度订阅支出</span>
              <span className={styles.mockTag}>已识别 12 个</span>
            </div>
            <strong className={styles.mockAmount}>¥3,588.00</strong>
            <div className={styles.mockBars}>
              <span className={styles.bar1} />
              <span className={styles.bar2} />
              <span className={styles.bar3} />
              <span className={styles.bar4} />
            </div>
            <div className={styles.mockRow}>
              <span>下次扣款</span>
              <span>3 天后 · ¥25.00</span>
            </div>
            <div className={styles.mockRow}>
              <span>待确认订阅</span>
              <span className={styles.mockWarn}>2 个</span>
            </div>
          </div>
          <div className={styles.glow} />
        </div>
      </section>

      <section className={styles.stepsSection} aria-labelledby="steps-title">
        <div className={styles.sectionHead}>
          <h2 id="steps-title">三步，看清每一笔自动续费</h2>
          <p>不用安装 App，不用授权登录，打开浏览器就能用。</p>
        </div>
        <ol className={styles.steps}>
          {STEPS.map((step) => (
            <li key={step.no} className={styles.step}>
              <span className={styles.stepNo} aria-hidden="true">
                {step.no}
              </span>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.privacy} aria-label="隐私承诺">
        <span className={styles.privacyIcon} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
            <path
              d="M12 3 5 6v5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-3Z"
              strokeLinejoin="round"
            />
            <path d="m9 12 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <div>
          <h2>所有数据只在你的浏览器里，永不上传</h2>
          <p>解析、分析、存储全部在本机完成；关闭页面后数据也只留在你的浏览器中。</p>
        </div>
        <Link to="/about" className={styles.privacyLink}>
          了解隐私细节
        </Link>
      </section>
    </div>
  );
}
