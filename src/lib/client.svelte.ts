import { createSlotSync, type SlotSync, type SlotSyncEventName } from '@slot-sync/slotsyncjs';
import { describeError, note, track } from './log.svelte';
import { sanitizeRetentionOverride, type RetentionOverride } from './policy';

const CONFIG_KEY = 'slotsync.playground.config';

interface PlaygroundConfig {
  gatewayUrl: string;
  cid: string;
  retentionOverride: RetentionOverride;
  /** null = 不传，用 SDK 默认（maxEntries 256 / maxBytes 32 MiB）。 */
  cacheMaxEntries: number | null;
  cacheMaxBytes: number | null;
}

/** cache 容量只接受 null（用 SDK 默认）或非负安全整数；其他值回落为默认。 */
export function sanitizeCacheLimit(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0 ? raw : null;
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
        cacheMaxEntries: sanitizeCacheLimit(parsed.cacheMaxEntries),
        cacheMaxBytes: sanitizeCacheLimit(parsed.cacheMaxBytes),
      };
    }
  } catch {
    // 配置损坏时回落默认值
  }
  return {
    gatewayUrl: 'http://127.0.0.1:8080',
    cid: 'playground',
    retentionOverride: {},
    cacheMaxEntries: null,
    cacheMaxBytes: null,
  };
}

const SDK_EVENTS: readonly SlotSyncEventName[] = [
  'offline',
  'online',
  'scope-denied',
  'cid-deleted',
  'auth-expired',
];

const EVENT_COPY: Record<SlotSyncEventName, { status: string; summary: string }> = {
  offline: { status: 'OFFLINE', summary: '浏览器离线，后续读走本地缓存 / 条件写重试' },
  online: { status: 'ONLINE', summary: '浏览器恢复在线' },
  'scope-denied': { status: '403', summary: '令牌有效但没有该 cid 的 scope' },
  'cid-deleted': { status: '404', summary: 'cid 已在网关侧删除，需要重新授权' },
  'auth-expired': { status: '401', summary: 'refresh 被拒，token 与值缓存已清空' },
};

/** 全站单实例状态：连接配置 + SDK 实例 + 认证状态。 */
class ClientState {
  gatewayUrl = $state(loadConfig().gatewayUrl);
  cid = $state(loadConfig().cid);
  /** 合并流：应用侧 retention 覆盖；空对象 = 不传 policy，用 SDK 默认值。 */
  retentionOverride = $state<RetentionOverride>(loadConfig().retentionOverride);
  cacheMaxEntries = $state<number | null>(loadConfig().cacheMaxEntries);
  cacheMaxBytes = $state<number | null>(loadConfig().cacheMaxBytes);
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

  private persist(): void {
    try {
      localStorage.setItem(
        CONFIG_KEY,
        JSON.stringify({
          gatewayUrl: this.gatewayUrl,
          cid: this.cid,
          retentionOverride: this.retentionOverride,
          cacheMaxEntries: this.cacheMaxEntries,
          cacheMaxBytes: this.cacheMaxBytes,
        }),
      );
    } catch {
      // localStorage 不可用（隐私模式）时只影响持久化，不影响当前会话
    }
  }

  /** 用当前配置构造 SDK 实例；redirectUri 固定为站点根路径。 */
  connect(): void {
    this.persist();
    this.dropInstance();
    const hasOverride = Object.keys(this.retentionOverride).length > 0;
    const sync = createSlotSync({
      gatewayUrl: this.gatewayUrl,
      cid: this.cid,
      // base './' 构建下 import.meta.env.BASE_URL 是 './'，不能直接拼在 origin 后
      // （会拼出 http://host./ 非法 URL）；用 URL 解析得到站点根。
      redirectUri: new URL('.', window.location.href).href,
      ...(hasOverride ? { policy: { retention: this.retentionOverride } } : {}),
      // cache 选项只在构造时读取：改容量必须走本方法重建实例（undefined = SDK 默认）。
      cache: {
        maxEntries: this.cacheMaxEntries ?? undefined,
        maxBytes: this.cacheMaxBytes ?? undefined,
      },
    });
    for (const event of SDK_EVENTS) {
      sync.on(event, (payload) => {
        const copy = EVENT_COPY[event];
        note({
          type: 'event',
          method: event,
          status: copy.status,
          ok: event === 'offline' || event === 'online',
          summary: payload ? `${copy.summary}：${describeError(payload)}` : copy.summary,
        });
        if (event === 'auth-expired' || event === 'cid-deleted') {
          this.status = sync.auth.status;
        }
      });
    }
    this.sync = sync;
    this.status = sync.auth.status;
    this.constructedOverrideJson = this.overrideJson();
    note({
      type: 'op',
      method: 'createSlotSync',
      status: 'OK',
      summary: `gateway=${this.gatewayUrl} cid=${this.cid} policy=${
        hasOverride ? JSON.stringify({ retention: this.retentionOverride }) : '默认'
      } cache=${
        this.cacheMaxEntries === null && this.cacheMaxBytes === null
          ? '默认'
          : `maxEntries=${this.cacheMaxEntries ?? '默认'}, maxBytes=${this.cacheMaxBytes ?? '默认'}`
      }`,
      request: {
        gatewayUrl: this.gatewayUrl,
        cid: this.cid,
        policy: hasOverride ? { retention: this.retentionOverride } : undefined,
        cache: { maxEntries: this.cacheMaxEntries, maxBytes: this.cacheMaxBytes },
        redirectUri: new URL('.', window.location.href).href,
      },
    });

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
      note({ type: 'op', method: '回调', status: 'PENDING', summary: 'OAuth 回调：等待 SDK 换 token' });
      await sync.auth.login();
      this.status = sync.auth.status;
      note({
        type: 'op',
        method: 'auth.login',
        status: 'OK',
        summary: `回调换 token 完成，status=${this.status}`,
      });
    } catch (error) {
      this.status = sync.auth.status;
      note({
        type: 'error',
        method: 'auth.login',
        status: 'ERROR',
        ok: false,
        summary: `回调换 token 失败：${describeError(error)}`,
      });
    } finally {
      this.busy = false;
    }
  }

  /** 丢弃当前 SDK 实例（不登出、不清 token）：页面回到未连接视图。 */
  disconnect(): void {
    this.sync = null;
    this.status = 'anonymous';
  }

  private dropInstance(): void {
    this.sync = null;
  }

  /** 「重新连接」：回到连接视图，保留网关/应用草稿。 */
  reconnect(): void {
    this.disconnect();
    note({ type: 'op', method: 'reconnect', status: 'OK', summary: '回到连接表单（当前实例已丢弃，token 保留）' });
  }

  async login(): Promise<void> {
    if (!this.sync) this.connect();
    let sync = this.sync;
    if (!sync) return;
    this.busy = true;
    try {
      if (this.policyOverrideChanged()) {
        // policy 是构造参数；合并流是只读建议：只需以新 policy 重建实例，
        // 让下一次 authorize（新建 cid）携带它。不必登出——policy 对已登记的
        // cid 不生效，已登录时 auth.login() 会直接复用现有 token（不触发 authorize）。
        this.connect();
        sync = this.sync;
        if (!sync) return;
      }
      const active = this.sync;
      if (!active) return;
      await track({
        method: 'auth.login',
        request: { gatewayUrl: this.gatewayUrl, cid: this.cid },
        run: () => active.auth.login(),
        summary: () => `登录完成（status=${this.status}）`,
        response: () => ({ status: this.sync?.auth.status ?? 'anonymous' }),
      });
      this.status = this.sync?.auth.status ?? 'anonymous';
    } catch {
      // track 已记录错误行；这里只同步界面状态
      if (this.sync) this.status = this.sync.auth.status;
    } finally {
      this.busy = false;
    }
  }

  async logout(): Promise<void> {
    const sync = this.sync;
    if (!sync) return;
    try {
      await track({
        method: 'auth.logout',
        run: () => sync.auth.logout(),
        summary: '已登出（动态注册记录保留）',
        response: () => ({ status: sync.auth.status }),
      });
      this.status = sync.auth.status;
    } catch {
      // track 已记录错误行
    }
  }
}

export const client = new ClientState();
