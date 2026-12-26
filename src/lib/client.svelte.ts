import { createSlotSync, type SlotSync } from '@slot-sync/slotsyncjs';
import { describeError, log } from './log';

const CONFIG_KEY = 'slotsync.playground.config';

interface PlaygroundConfig {
  gatewayUrl: string;
  cid: string;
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
    cacheMaxEntries: null,
    cacheMaxBytes: null,
  };
}

/** 全站单实例状态：连接配置 + SDK 实例 + 认证状态。 */
class ClientState {
  gatewayUrl = $state(loadConfig().gatewayUrl);
  cid = $state(loadConfig().cid);
  cacheMaxEntries = $state<number | null>(loadConfig().cacheMaxEntries);
  cacheMaxBytes = $state<number | null>(loadConfig().cacheMaxBytes);
  status = $state<'anonymous' | 'authenticated' | 'expired'>('anonymous');
  sync = $state<SlotSync | null>(null);
  busy = $state(false);

  /** 用当前配置构造 SDK 实例；redirectUri 固定为站点根路径。 */
  connect(): void {
    localStorage.setItem(
      CONFIG_KEY,
      JSON.stringify({
        gatewayUrl: this.gatewayUrl,
        cid: this.cid,
        cacheMaxEntries: this.cacheMaxEntries,
        cacheMaxBytes: this.cacheMaxBytes,
      }),
    );
    this.disconnect();
    const sync = createSlotSync({
      gatewayUrl: this.gatewayUrl,
      cid: this.cid,
      // base './' 构建下 import.meta.env.BASE_URL 是 './'，不能直接拼在 origin 后
      // （会拼出 http://host./ 非法 URL）；用 URL 解析得到站点根。
      redirectUri: new URL('.', window.location.href).href,
      // cache 选项只在构造时读取：改容量必须走本方法重建实例（undefined = SDK 默认）。
      cache: {
        maxEntries: this.cacheMaxEntries ?? undefined,
        maxBytes: this.cacheMaxBytes ?? undefined,
      },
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
    const cacheDesc =
      this.cacheMaxEntries === null && this.cacheMaxBytes === null
        ? 'default'
        : `maxEntries=${this.cacheMaxEntries ?? 'default'}, maxBytes=${this.cacheMaxBytes ?? 'default'}`;
    log('op', `createSlotSync(gateway=${this.gatewayUrl}, cid=${this.cid}, cache={${cacheDesc}})`);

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
    const sync = this.sync;
    if (!sync) return;
    this.busy = true;
    try {
      log('op', 'auth.login() — 动态注册（首次）→ authorize 跳转');
      await sync.auth.login();
      this.status = sync.auth.status;
      log('ok', `auth.login() 完成，status=${this.status}`);
    } catch (error) {
      log('err', `auth.login(): ${describeError(error)}`);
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
