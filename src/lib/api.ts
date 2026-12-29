import type { Policy, SlotListResponse, SlotSync, Value } from '@slot-sync/slotsyncjs';
import { draftToJson, valueToJson, byteLength } from './format';
import { track } from './log.svelte';

/** 每个 SDK 方法一个带日志的调用包装：请求参数 / 响应 / 耗时 / 错误都在这里统一记录。 */

export function apiGet(sync: SlotSync, sid: string): Promise<Uint8Array | null> {
  return track({
    method: 'get',
    request: { sid },
    run: () => sync.get(sid),
    summary: (value) => `${sid} ${value === null ? '不存在' : `${value.length} B`}`,
    response: (value) => valueToJson(value),
  });
}

export function apiGetSWR(sync: SlotSync, sid: string): Promise<Uint8Array | null> {
  return track({
    method: 'getSWR',
    type: 'cache',
    status: 'SWR',
    request: { sid },
    run: () => sync.getSWR(sid),
    summary: (value) =>
      `${sid} ${value === null ? '不存在' : `${value.length} B`}（命中缓存时立即返回旧值）`,
    response: (value) => valueToJson(value),
  });
}

export function apiPut(sync: SlotSync, sid: string, value: string): Promise<void> {
  const bytes = byteLength(value);
  return track({
    method: 'put',
    request: { sid, value: draftToJson(value), bytes },
    run: () => sync.put(sid, value),
    summary: `${sid} 写入 ${bytes} B`,
    response: () => ({ written: bytes }),
  });
}

export function apiDelete(sync: SlotSync, sid: string): Promise<void> {
  return track({
    method: 'delete',
    request: { sid },
    run: () => sync.delete(sid),
    summary: `${sid} 已删除（幂等）`,
    response: () => ({ deleted: true }),
  });
}

export interface ConditionalStats {
  calls: number;
  /** 412 冲突后重跑的 merge 回调次数（attempts > 0）。 */
  conflicts: number;
}

export function apiPutConditional(
  sync: SlotSync,
  sid: string,
  produce: (old: Value | null, attempts: number) => string,
  valueDraft: string,
  maxRetries: number | null,
): Promise<ConditionalStats> {
  const stats: ConditionalStats = { calls: 0, conflicts: 0 };
  const options = maxRetries === null ? undefined : { maxRetries };
  return track({
    method: 'putConditional',
    request: { sid, value: draftToJson(valueDraft), options },
    run: async () => {
      await sync.putConditional(
        sid,
        (old, attempts) => {
          stats.calls += 1;
          if (attempts > 0) stats.conflicts += 1;
          return produce(old, attempts);
        },
        options,
      );
      return stats;
    },
    summary: () => `${sid} merge 回调 ${stats.calls} 次，412 重跑 ${stats.conflicts} 次`,
    response: (value) => value,
  });
}

export function apiDeleteConditional(
  sync: SlotSync,
  sid: string,
  maxRetries: number | null,
): Promise<ConditionalStats> {
  const stats: ConditionalStats = { calls: 0, conflicts: 0 };
  const options = maxRetries === null ? undefined : { maxRetries };
  return track({
    method: 'deleteConditional',
    request: { sid, predicate: '() => true', options },
    run: async () => {
      await sync.deleteConditional(
        sid,
        (_old, attempts) => {
          stats.calls += 1;
          if (attempts > 0) stats.conflicts += 1;
          return true;
        },
        options,
      );
      return stats;
    },
    summary: () => `${sid} predicate 回调 ${stats.calls} 次，412 重跑 ${stats.conflicts} 次`,
    response: (value) => value,
  });
}

export function apiList(
  sync: SlotSync,
  range: { start: number; end: number } | null,
): Promise<SlotListResponse> {
  return track({
    method: 'list',
    request: range,
    run: () => (range ? sync.list(range) : sync.list()),
    summary: (result) => `total=${result.total}，本页 ${result.slots.length} 条`,
    response: (result) => result,
  });
}

export function apiPolicyGet(sync: SlotSync): Promise<Policy> {
  return track({
    method: 'policy.get',
    request: undefined,
    run: () => sync.policy.get(),
    summary: '读取当前生效策略',
    response: (policy) => policy,
  });
}
