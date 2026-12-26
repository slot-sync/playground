<script lang="ts">
  import { client, sanitizeCacheLimit } from '../lib/client.svelte';
  import { describeError, log } from '../lib/log';

  // 容量草稿：改动后必须点「应用」经 client.connect() 重建实例才生效（构造参数只在构造时读取）。
  let maxEntries = $state<number | null>(client.cacheMaxEntries);
  let maxBytes = $state<number | null>(client.cacheMaxBytes);

  const dirty = $derived(
    maxEntries !== client.cacheMaxEntries || maxBytes !== client.cacheMaxBytes,
  );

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

</script>

<section class="panel">
  <h2>缓存契约</h2>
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
    <span class="muted">留空 = SDK 默认（256 条 / 32 MiB）；0 = 关闭留存。</span>
  </div>
  {#if cacheError}
    <p style="color: var(--err); margin: 6px 0 0;">{cacheError}</p>
  {/if}
  <div class="row" style="margin-top: 10px;">
    <span class="badge {online ? 'ok' : 'err'}">浏览器网络：{online ? 'online' : 'offline'}</span>
    <span class="muted">探针用「单 slot 读写」页的 getSWR / get；演示步骤见 README。</span>
  </div>
</section>
