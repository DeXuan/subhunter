import { Component, type ErrorInfo, type ReactNode } from 'react';
import styles from './ErrorBoundary.module.css';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/** 应用级错误边界：单点异常不再白屏 */
export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : '未知错误',
    };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[SubHunter] 未捕获异常：', error, info.componentStack);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div className={styles.wrap} role="alert">
          <div className={styles.card}>
            <div className={styles.icon} aria-hidden="true">
              !
            </div>
            <h1 className={styles.title}>页面出了点问题</h1>
            <p className={styles.text}>
              别担心，你的账单数据仍然安全地保存在浏览器本地，没有被上传到任何服务器。
            </p>
            {this.state.message ? (
              <p className={styles.detail}>
                错误信息：<code>{this.state.message}</code>
              </p>
            ) : null}
            <div className={styles.actions}>
              <button type="button" className="btn btnPrimary" onClick={this.handleRetry}>
                重试
              </button>
              <button
                type="button"
                className="btn btnSecondary"
                onClick={() => window.location.reload()}
              >
                刷新页面
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
