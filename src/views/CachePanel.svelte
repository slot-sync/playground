<script lang="ts">
  import { NetworkError } from '@slot-sync/slotsyncjs';
  import { client, sanitizeCacheLimit } from '../lib/client.svelte';
  import { describeError, describeValue, log } from '../lib/log';

  // 容量草稿：改动后必须点「应用」经 client.connect() 重建实例才生效（构造参数只在构造时读取）。
  let maxEntries = $state<number | null>(client.cacheMaxEntries);
  let maxBytes = $state<number | null>(client.cacheMaxBytes);

  const dirty = $derived(
    maxEntries !== client.cacheMaxEntries || maxBytes !== client.cacheMaxBytes,
  );

  let sid = $state('counter');
  let busy = $state(false);
  let online = $state(navigator.onLine);
  let cacheError = $state('');

  $effect(() => {
    const on = (): void => {
      online = true;
    };
    const off = (): void => {
      online = false;
    };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  });

  function applyCache(): void {
    if (!dirty) return;
    cacheError = '';
    // 非法值必须在进 SDK 之前挡住：resolveCacheLimits 会抛 invalid_options，重连失败还可能导致页面白屏。
    if (sanitizeCacheLimit(maxEntries) !== maxEntries || sanitizeCacheLimit(maxBytes) !== maxBytes) {
      cacheError = 'cache.maxEntries / maxBytes 必须留空（SDK 默认）或填非负整数。';
      return;
    }
    const previous = { maxEntries: client.cacheMaxEntries, maxBytes: client.cacheMaxBytes };
    client.cacheMaxEntries = maxEntries;
    client.cacheMaxBytes = maxBytes;
    try {
      log(
        'op',
        `应用 cache 容量并重建实例：maxEntries=${maxEntries ?? 'default'}, maxBytes=${maxBytes ?? 'default'}`,
      );
      client.connect();
    } catch (error) {
      // connect() 在构造前已持久化配置：失败时回滚输入与 client 值，并用旧值重建，避免坏配置残留。
      log('err', `应用 cache 容量失败: ${describeError(error)}`);
      client.cacheMaxEntries = previous.maxEntries;
      client.cacheMaxBytes = previous.maxBytes;
      maxEntries = previous.maxEntries;
      maxBytes = previous.maxBytes;
      cacheError = `应用失败，已恢复原容量：${describeError(error)}`;
      try {
        client.connect();
      } catch (rollbackError) {
        log('err', `恢复原容量时重建实例仍失败: ${describeError(rollbackError)}`);
      }
    }
  }

  async function probe(name: string, fn: () => Promise<Uint8Array | null>): Promise<void> {
    if (!client.sync || busy) return;
    busy = true;
    try {
      log('op', `${name}(sid=${JSON.stringify(sid)}) — 缓存探针`);
      const startedAt = performance.now();
      const result = await fn();
      log(
        'ok',
        `${name} → ${describeValue(result)}（${Math.round(performance.now() - startedAt)}ms）`,
      );
    } catch (error) {
      if (error instanceof NetworkError) {
        log('err', `${name}: ${describeError(error)}（断网且本 tab 无该 sid 的缓存）`);
      } else {
        log('err', `${name}: ${describeError(error)}`);
      }
    } finally {
      busy = false;
    }
  }
</script>

<section class="panel">
  <h2>缓存契约（有界本地缓存 · tab 隔离 · 清理矩阵 · 离线回退）</h2>
  <div class="row">
    <label>
      cache.maxEntries
      <input type="number" bind:value={maxEntries} min="0" step="1" placeholder="256" style="width: 110px;" />
    </label>
    <label>
      cache.maxBytes
      <input type="number" bind:value={maxBytes} min="0" step="1" placeholder="33554432" style="width: 130px;" />
    </label>
    <button onclick={applyCache} disabled={!dirty}>应用并重建实例</button>
    <span class="muted">留空 = SDK 默认（256 条 / 32 MiB）；0 = 关闭本地留存。淘汰按最久未用，不按时间。</span>
  </div>
  {#if cacheError}
    <p style="color: var(--err); margin: 6px 0 0;">{cacheError}</p>
  {/if}
  <div class="row" style="margin-top: 10px;">
    <label>探针 sid <input bind:value={sid} style="width: 140px;" /></label>
    <button onclick={() => probe('getSWR', () => client.sync!.getSWR(sid))} disabled={busy}>
      getSWR 探针
    </button>
    <button class="secondary" onclick={() => probe('get', () => client.sync!.get(sid))} disabled={busy}>
      get 探针（离线回退）
    </button>
    <span class="badge {online ? 'ok' : 'err'}">浏览器网络：{online ? 'online' : 'offline'}</span>
    <span class="muted">SDK 的 offline/online 事件也会出现在下方日志。</span>
  </div>
  <details style="margin-top: 10px;">
    <summary class="muted">演示步骤（需网关与双 tab / 断网配合）</summary>
    <ol class="muted" style="margin: 8px 0 0;">
      <li>
        <b>离线回退</b>：在线时点「getSWR 探针」建立本地缓存 → 用 DevTools 切 Offline（或断网）→ 点「get
        探针」返回缓存值；换一个从未读过的 sid 再点「get 探针」→ 抛 <code>NetworkError</code>。
      </li>
      <li>
        <b>tab 隔离</b>：同源开两个 tab。tab A 在线时 get/getSWR 某 sid 建立缓存；两个 tab 同时断网后分别点「get
        探针」：A 返回缓存值，B（从未缓存该 sid）抛 <code>NetworkError</code>——同源 tab 不共享本地值。
      </li>
      <li>
        <b>清理矩阵</b>：任一清理动作都会清掉该 cid 作用域的缓存（跨 tab 生效）——①
        登出（连接面板）；② refresh 被拒 → <code>auth-expired</code> 事件；③ 网关删 cid →
        <code>cid-deleted</code> 事件。验证：建立缓存并断网确认「get 探针」能回缓存 → 恢复网络执行清理动作 →
        重新授权后直接断网再点「get 探针」→ 应抛 <code>NetworkError</code>（缓存已被清）。
      </li>
      <li>
        <b>容量上限</b>：把 maxEntries 设为 1 并「应用并重建实例」→ 在线依次 getSWR 两个不同 sid →
        断网后分别「get 探针」：较早的 sid 已被淘汰（抛 <code>NetworkError</code>），最近读过的仍在缓存。
      </li>
    </ol>
  </details>
</section>
