/**
 * 结构化日志
 *
 * 只在开发模式输出到 console，生产构建静默；统一带模块前缀，便于过滤。
 */

/** 日志级别 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

/** 日志附带的上下文 */
export type LogMeta = Record<string, unknown>;

/** 日志器接口 */
export interface Logger {
  debug(message: string, meta?: LogMeta): void;
  info(message: string, meta?: LogMeta): void;
  warn(message: string, meta?: LogMeta): void;
  error(message: string, meta?: LogMeta): void;
  /** 创建带子模块名的日志器 */
  child(scope: string): Logger;
}

/** 判断是否开发模式（非 Vite 环境或测试环境默认关闭） */
function isDevMode(): boolean {
  try {
    const env = import.meta.env;
    if (!env?.DEV) return false;
    return env.MODE !== 'test';
  } catch {
    return false;
  }
}

const DEV = isDevMode();

/**
 * 创建结构化日志器。
 *
 * @param scope 模块名，例如 `csv.alipay`
 * @returns Logger 实例
 */
export function createLogger(scope = ''): Logger {
  const prefix = scope ? `[subhunter:${scope}]` : '[subhunter]';

  const emit = (level: LogLevel, message: string, meta?: LogMeta): void => {
    if (!DEV) return;
    const payload = meta && Object.keys(meta).length > 0 ? meta : undefined;
    switch (level) {
      case 'debug':
        console.debug(prefix, message, payload ?? '');
        break;
      case 'info':
        console.info(prefix, message, payload ?? '');
        break;
      case 'warn':
        console.warn(prefix, message, payload ?? '');
        break;
      case 'error':
        console.error(prefix, message, payload ?? '');
        break;
    }
  };

  return {
    debug: (message, meta) => emit('debug', message, meta),
    info: (message, meta) => emit('info', message, meta),
    warn: (message, meta) => emit('warn', message, meta),
    error: (message, meta) => emit('error', message, meta),
    child: (childScope) => createLogger(scope ? `${scope}.${childScope}` : childScope),
  };
}

/** 默认日志器 */
export const logger: Logger = createLogger();
