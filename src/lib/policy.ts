import type { Policy, PolicyRetention } from '@slot-sync/slotsyncjs';

/** PolicyConfig['retention']：应用侧 retention 覆盖，逐字段可选（合并流）。 */
export type RetentionOverride = Partial<PolicyRetention>;

/** 策略编辑表单的字符串形态（与 text/number input、select 的 value 一一对应）。 */
export interface RetentionDraft {
  window: string;
  min_age: string;
  top: string;
  rank: string;
  expire_checkpoint: string;
  rescan_reclaimed: string;
}

export interface ParsedRetentionDraft {
  /** 表单全部合法时为完整策略；任一字段非法时为 null。 */
  policy: Policy | null;
  errors: string[];
}

/** 策略 spec v1：window = 正整数 + 单位（s|min|h|d|w|mon|y）。 */
export function isValidRetentionWindow(value: string): boolean {
  const match = /^(\d+)(s|min|h|d|w|mon|y)$/.exec(value);
  if (!match) return false;
  const n = Number(match[1]);
  return Number.isSafeInteger(n) && n > 0;
}

/** 策略 spec v1：min_age 为正整数（微秒）；限制在 JS 安全整数内避免 JSON 丢精度。 */
export function isValidMinAge(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

/** 策略 spec v1：top 为 1..Integer.MAX_VALUE 的整数。 */
export function isValidTop(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0 && value <= 2147483647;
}

/** 只接受已知字段与通过策略 spec v1 校验的值，损坏/非法/多余字段静默丢弃。 */
export function sanitizeRetentionOverride(raw: unknown): RetentionOverride {
  const out: RetentionOverride = {};
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  if (typeof r.window === 'string' && isValidRetentionWindow(r.window)) out.window = r.window;
  if (typeof r.min_age === 'number' && isValidMinAge(r.min_age)) out.min_age = r.min_age;
  if (typeof r.top === 'number' && isValidTop(r.top)) out.top = r.top;
  if (r.rank === 'age' || r.rank === 'recency') out.rank = r.rank;
  if (typeof r.expire_checkpoint === 'boolean') out.expire_checkpoint = r.expire_checkpoint;
  if (typeof r.rescan_reclaimed === 'boolean') out.rescan_reclaimed = r.rescan_reclaimed;
  return out;
}

/** 固定 v / retention 字段顺序，便于把网关返回值与表单草稿做稳定比较。 */
export function canonicalPolicy(policy: Policy): Policy {
  return {
    v: 1,
    retention: {
      window: policy.retention.window,
      min_age: policy.retention.min_age,
      top: policy.retention.top,
      rank: policy.retention.rank,
      expire_checkpoint: policy.retention.expire_checkpoint,
      rescan_reclaimed: policy.retention.rescan_reclaimed,
    },
  };
}

/** 校验并组装策略 spec v1 的完整 Policy（全部字段必填）。 */
export function parseRetentionDraft(draft: RetentionDraft): ParsedRetentionDraft {
  const errors: string[] = [];

  const windowValue = draft.window.trim();
  if (!isValidRetentionWindow(windowValue)) {
    errors.push('window 需为正整数加单位 s/min/h/d/w/mon/y，如 "1w"');
  }

  const minAgeText = draft.min_age.trim();
  const minAgeValue = Number(minAgeText);
  if (!minAgeText || !isValidMinAge(minAgeValue)) {
    errors.push('min_age 需为正整数（微秒）');
  }

  const topText = draft.top.trim();
  const topValue = Number(topText);
  if (!topText || !isValidTop(topValue)) {
    errors.push('top 需为 1..2147483647 的整数');
  }

  const rankValue = draft.rank === 'age' || draft.rank === 'recency' ? draft.rank : null;
  if (rankValue === null) errors.push('rank 需为 age 或 recency');

  const expireValue =
    draft.expire_checkpoint === 'true' ? true : draft.expire_checkpoint === 'false' ? false : null;
  if (expireValue === null) errors.push('expire_checkpoint 需为 true 或 false');

  const rescanValue =
    draft.rescan_reclaimed === 'true' ? true : draft.rescan_reclaimed === 'false' ? false : null;
  if (rescanValue === null) errors.push('rescan_reclaimed 需为 true 或 false');

  if (
    errors.length > 0 ||
    rankValue === null ||
    expireValue === null ||
    rescanValue === null
  ) {
    return { policy: null, errors };
  }

  return {
    policy: {
      v: 1,
      retention: {
        window: windowValue,
        min_age: minAgeValue,
        top: topValue,
        rank: rankValue,
        expire_checkpoint: expireValue,
        rescan_reclaimed: rescanValue,
      },
    },
    errors,
  };
}

/** 与 OAuth authorize 的 policy 扩展参数同一编码：base64url(JSON)，不带 padding。 */
export function encodePolicyPayload(policy: Policy): string {
  const bytes = new TextEncoder().encode(JSON.stringify(canonicalPolicy(policy)));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * 生成网关 WebUI 的「策略覆盖」页面预填链接（格式与 slot-sync/slotsync#88 合并的实现一致）：
 * `/dashboard?tab=spaces&cid=<cid>&policy=<base64url(JSON)>`。
 * 链接只预填编辑表单，不会写入策略；用户仍需在 WebUI 核对并保存。
 * 不从 SDK 的 `SlotSync.policy.editUrl()` 取链接：它编码的是实例构造时合并的
 * 配置，而本面板要编码的是登录后读取、再由用户编辑的任意草稿。
 */
export function buildPolicyEditUrl(
  gatewayUrl: string,
  cid: string,
  policy: Policy,
  pageOrigin: string = window.location.origin,
): string {
  const base = new URL(gatewayUrl || pageOrigin, pageOrigin).toString().replace(/\/+$/, '');
  const url = new URL(`${base}/dashboard`);
  url.searchParams.set('tab', 'spaces');
  url.searchParams.set('cid', cid);
  url.searchParams.set('policy', encodePolicyPayload(policy));
  return url.toString();
}
