import {
  CidDeletedError,
  NetworkError,
  RateLimitedError,
  ScopeDeniedError,
  SlotSyncError,
} from '@slot-sync/slotsyncjs';

export type LogType = 'op' | 'event' | 'cache' | 'error';

export const LOG_TYPE_LABELS: Record<LogType, string> = {
  op: '操作',
  event: '事件',
  cache: '缓存',
  error: '错误',
};

export interface LogEntry {
  id: number;
  /** epoch ms；显示时按本地时区格式化。 */
  ts: number;
  type: LogType;
  /** SDK 方法名或事件名。 */
  method: string;
  /** 状态徽章文本：OK / 412 / CACHE / PUSH / ERROR …。 */
  status: string;
  /** 级别：正常 true，异常 false。 */
  ok: boolean;
  /** 调用耗时；订阅事件等无耗时场景为 null。 */
  durationMs: number | null;
  summary: string;
  request?: unknown;
  response?: unknown;
}

const MAX_ENTRIES = 400;

/** 结构化操作日志：最新在上，超限裁掉最旧的。 */
class LogStore {
  entries = $state<LogEntry[]>([]);
  #nextId = 1;

  push(entry: Omit<LogEntry, 'id' | 'ts'>): void {
    const item: LogEntry = { id: this.#nextId++, ts: Date.now(), ...entry };
    this.entries = [item, ...this.entries].slice(0, MAX_ENTRIES);
  }

  clear(): void {
    this.entries = [];
  }
}

export const logs = new LogStore();

/** 把 SDK typed error 摊平成可读的一行：类名 + code + status + 专属字段。 */
export function describeError(error: unknown): string {
  if (error instanceof RateLimitedError) {
    return `RateLimitedError (429, retryAfter=${error.retryAfter}s): ${error.message}`;
  }
  if (error instanceof ScopeDeniedError) {
    return `ScopeDeniedError (403 insufficient_scope): ${error.message}`;
  }
  if (error instanceof CidDeletedError) {
    return `CidDeletedError (404 cid_not_found): ${error.message}`;
  }
  if (error instanceof NetworkError) {
    return `NetworkError: ${error.message}`;
  }
  if (error instanceof SlotSyncError) {
    const parts = [error.name];
    if (error.status !== undefined) parts.push(`status=${error.status}`);
    if (error.code !== undefined) parts.push(`code=${error.code}`);
    return `${parts.join(' ')}: ${error.message}`;
  }
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}

/** 错误对应的状态徽章文本：优先 HTTP 状态码，网络错误给 NETWORK，其余 ERROR。 */
export function errorStatus(error: unknown): string {
  if (error instanceof RateLimitedError) return '429';
  if (error instanceof ScopeDeniedError) return '403';
  if (error instanceof CidDeletedError) return '404';
  if (error instanceof NetworkError) return 'NETWORK';
  if (error instanceof SlotSyncError && error.status !== undefined) return String(error.status);
  return 'ERROR';
}

export interface TrackOptions<T> {
  method: string;
  type?: LogType;
  request?: unknown;
  run: () => Promise<T>;
  status?: string | ((result: T) => string);
  summary?: string | ((result: T) => string);
  response?: (result: T) => unknown;
}

/**
 * 包一次 SDK 调用：计时、记录请求参数与响应、把 typed error 记成错误行后原样抛出。
 * 调用方照常 try/catch 处理界面态，日志不会漏。
 */
export async function track<T>(options: TrackOptions<T>): Promise<T> {
  const startedAt = performance.now();
  const elapsed = (): number => Math.round(performance.now() - startedAt);
  try {
    const result = await options.run();
    logs.push({
      type: options.type ?? 'op',
      method: options.method,
      status:
        typeof options.status === 'function' ? options.status(result) : (options.status ?? 'OK'),
      ok: true,
      durationMs: elapsed(),
      summary:
        typeof options.summary === 'function' ? options.summary(result) : (options.summary ?? ''),
      request: options.request,
      response: options.response?.(result),
    });
    return result;
  } catch (error) {
    logs.push({
      type: 'error',
      method: options.method,
      status: errorStatus(error),
      ok: false,
      durationMs: elapsed(),
      summary: describeError(error),
      request: options.request,
      response: { error: describeError(error) },
    });
    throw error;
  }
}

export interface NoteOptions {
  method: string;
  summary: string;
  status?: string;
  type?: LogType;
  ok?: boolean;
  request?: unknown;
  response?: unknown;
  durationMs?: number | null;
}

/** 非调用类日志：订阅推送、SDK 事件、实例重建等。 */
export function note(options: NoteOptions): void {
  logs.push({
    type: options.type ?? 'event',
    method: options.method,
    status: options.status ?? 'EVENT',
    ok: options.ok ?? true,
    durationMs: options.durationMs ?? null,
    summary: options.summary,
    request: options.request,
    response: options.response,
  });
}
