import {
  CidDeletedError,
  NetworkError,
  RateLimitedError,
  ScopeDeniedError,
  SlotSyncError,
} from '@slot-sync/slotsyncjs';

export interface LogEntry {
  id: number;
  time: string;
  kind: 'op' | 'ok' | 'err' | 'event' | 'push';
  text: string;
}

let nextId = 1;
const entries: LogEntry[] = [];
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeLog(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function logEntries(): readonly LogEntry[] {
  return entries;
}

export function log(kind: LogEntry['kind'], text: string): void {
  entries.unshift({
    id: nextId++,
    time: new Date().toISOString().slice(11, 23),
    kind,
    text,
  });
  if (entries.length > 300) entries.length = 300;
  emit();
}

export function clearLog(): void {
  entries.length = 0;
  emit();
}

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

const decoder = new TextDecoder();

/** 值展示：能无损 UTF-8 解码就显示文本，否则显示字节摘要。 */
export function describeValue(value: Uint8Array | null): string {
  if (value === null) return '(不存在/已删除)';
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(value);
    return JSON.stringify(text);
  } catch {
    const head = Array.from(value.slice(0, 16))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join(' ');
    return `<${value.length} bytes> ${head}${value.length > 16 ? ' …' : ''}`;
  }
}

export { decoder };