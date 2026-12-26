import {
  createSlotSync,
  type PolicyRetention,
  type SlotSync,
} from '@slot-sync/slotsyncjs';
import { describeError, log } from './log';

const CONFIG_KEY = 'slotsync.playground.config';

/** PolicyConfig['retention']：应用侧 retention 覆盖，逐字段可选。 */
export type RetentionOverride = Partial<PolicyRetention>;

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

interface PlaygroundConfig {
  gatewayUrl: string;
  cid: string;
  retentionOverride: RetentionOverride;
}

/** 只接受已知字段与通过策略 spec v1 校验的值，损坏/非法/多余字段静默丢弃。 */
function sanitizeRetentionOverride(raw: unknown): RetentionOverride {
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

function loadConfig(): PlaygroundConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlaygroundConfig>;
      return {
        gatewayUrl: parsed.gatewayUrl ?? 'http://127.0.0.1:8080',
        cid: parsed.cid ?? 'playground',
        retentionOverride: sanitizeRetentionOverride(parsed.retentionOverride),
      };
    }
  } catch {
    // 配置损坏时回落默认值
  }
  return { gatewayUrl: 'http://127.0.0.1:8080', cid: 'playground', retentionOverride: {} };
}

/** 全站单实例状态：连接配置 + SDK 实例 + 认证状态。 */
class ClientState {
  gatewayUrl = $state(loadConfig().gatewayUrl);
  cid = $state(loadConfig().cid);
  /** 应用侧 retention 覆盖；空对象 = 不传 policy，用 SDK 默认值。 */
  retentionOverride = $state<RetentionOverride>(loadConfig().retentionOverride);
  status = $state<'anonymous' | 'authenticated' | 'expired'>('anonymous');
  sync = $state<SlotSync | null>(null);
  busy = $state(false);
  /** 当前实例构造时用的 override 快照（JSON），用于检测是否需要重建。 */
  private constructedOverrideJson: string | null = null;

  /** 当前 override 的稳定序列化。 */
  overrideJson(): string {
    return JSON.stringify(this.retentionOverride);
  }

  /** override 是否已不同于当前实例构造时的值（登录前需重建实例）。 */
  policyOverrideChanged(): boolean {
    return this.constructedOverrideJson !== this.overrideJson();
  }

  /** 用当前配置构造 SDK 实例；redirectUri 固定为站点根路径。 */
  connect(): void {
    localStorage.setItem(
      CONFIG_KEY,
      JSON.stringify({
        gatewayUrl: this.gatewayUrl,
        cid: this.cid,
        retentionOverride: this.retentionOverride,
      }),
    );
    this.disconnect();
    const hasOverride = Object.keys(this.retentionOverride).length > 0;
    const sync = createSlotSync({
      gatewayUrl: this.gatewayUrl,
      cid: this.cid,
      // base './' 构建下 import.meta.env.BASE_URL 是 './'，不能直接拼在 origin 后
      // （会拼出 http://host./ 非法 URL）；用 URL 解析得到站点根。
      redirectUri: new URL('.', window.location.href).href,
      ...(hasOverride ? { policy: { retention: this.retentionOverride } } : {}),
    });
    for (const event of ['offline', 'online', 'scope-denied', 'cid-deleted', 'auth-expired'] as const) {
      sync.on(event, (payload) => {
        log('event', payload ? `${event}: ${describeError(payload)}` : event);
        if (event === 'auth-expired' || event === 'cid-deleted') {
          this.status = sync.auth.status;
        }
      });
    }
    this.sync = sync;
    this.status = sync.auth.status;
    this.constructedOverrideJson = this.overrideJson();
    log(
      'op',
      `createSlotSync(gateway=${this.gatewayUrl}, cid=${this.cid}, policy=${
        hasOverride ? JSON.stringify({ retention: this.retentionOverride }) : '(SDK 默认值)'
      })`,
    );

    // OAuth 回调（?code&state 或 ?error）由 SDK 构造时异步换 token：
    // 等它完成再读状态（login() 在回调 URL 上只 await ready，不会重新跳转）。
    const params = new URLSearchParams(window.location.search);
    if (params.has('code') || params.has('error')) {
      void this.resumeCallback(sync);
    }
  }

  private async resumeCallback(sync: SlotSync): Promise<void> {
    this.busy = true;
    try {
      log('op', 'OAuth 回调：等待 SDK 换 token');
      await sync.auth.login();
      this.status = sync.auth.status;
      log('ok', `回调完成，status=${this.status}`);
    } catch (error) {
      this.status = sync.auth.status;
      log('err', `回调换 token: ${describeError(error)}`);
    } finally {
      this.busy = false;
    }
  }

  disconnect(): void {
    this.sync = null;
    this.status = 'anonymous';
  }

  async login(): Promise<void> {
    if (!this.sync) this.connect();
    let sync = this.sync;
    if (!sync) return;
    this.busy = true;
    try {
      if (this.policyOverrideChanged()) {
        // policy 是构造参数：已登录时 SDK 的 auth.login() 会直接用现有 token 返回，
        // 不会跳 authorize，新 policy 永远送不到网关。所以先登出清掉旧凭据，再以新 policy 重建。
        if (sync.auth.status !== 'anonymous') {
          log('op', 'policy override 已变更：先登出清除旧凭据，再以新 policy 重新授权');
          await sync.auth.logout();
          this.status = sync.auth.status;
        }
        this.connect();
        sync = this.sync;
        if (!sync) return;
      }
      log('op', 'auth.login() — 动态注册（首次）→ authorize 跳转');
      await sync.auth.login();
      this.status = sync.auth.status;
      log('ok', `auth.login() 完成，status=${this.status}`);
    } catch (error) {
      log('err', `auth.login(): ${describeError(error)}`);
      if (this.sync) this.status = this.sync.auth.status;
    } finally {
      this.busy = false;
    }
  }

  async logout(): Promise<void> {
    if (!this.sync) return;
    try {
      await this.sync.auth.logout();
      this.status = this.sync.auth.status;
      log('ok', 'auth.logout() 完成（动态注册记录保留）');
    } catch (error) {
      log('err', `auth.logout(): ${describeError(error)}`);
    }
  }
}

export const client = new ClientState();
