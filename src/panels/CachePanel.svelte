<script lang="ts">
  import Badge from '../lib/components/Badge.svelte';
  import Button from '../lib/components/Button.svelte';
  import { client, sanitizeCacheLimit } from '../lib/client.svelte';
  import { describeError, note } from '../lib/log.svelte';
  import { fieldLabelClass, inputClass } from '../lib/styles';

  // 容量草稿：改动后必须点「应用」经 client.connect() 重建实例才生效（构造参数只在构造时读取）。
  let maxEntries = $state<number | null>(client.cacheMaxEntries);
  let maxBytes = $state<number | null>(client.cacheMaxBytes);
  let cacheError = $state('');
  let online = $state(typeof navigator === 'undefined' ? true : navigator.onLine);

  const dirty = $derived(maxEntries !== client.cacheMaxEntries || maxBytes !== client.cacheMaxBytes);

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
      note({
        type: 'op',
        method: 'createSlotSync',
        status: 'OK',
        summary: `应用 cache 容量并重建实例：maxEntries=${maxEntries ?? '默认'}，maxBytes=${maxBytes ?? '默认'}`,
        request: { cache: { maxEntries, maxBytes } },
      });
      client.connect();
    } catch (error) {
      // connect() 在构造前已持久化配置：失败时回滚输入与 client 值，并用旧值重建，避免坏配置残留。
      note({
        type: 'error',
        method: 'createSlotSync',
        status: 'ERROR',
        ok: false,
        summary: `应用 cache 容量失败：${describeError(error)}`,
      });
      client.cacheMaxEntries = previous.maxEntries;
      client.cacheMaxBytes = previous.maxBytes;
      maxEntries = previous.maxEntries;
      maxBytes = previous.maxBytes;
      cacheError = `应用失败，已恢复原容量：${describeError(error)}`;
      try {
        client.connect();
      } catch (rollbackError) {
        note({
          type: 'error',
          method: 'createSlotSync',
          status: 'ERROR',
          ok: false,
          summary: `恢复原容量时重建实例仍失败：${describeError(rollbackError)}`,
        });
      }
    }
  }
</script>

<section class="rounded-[10px] border border-border bg-card text-card-foreground" aria-labelledby="cache-title">
  <div class="flex flex-col gap-3 p-4 sm:p-[18px]">
    <header class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-baseline gap-2">
        <h2 class="text-[14px] font-semibold" id="cache-title">缓存容量</h2>
        <span class="font-mono text-[11.5px] text-muted-foreground">createSlotSync(&#123; cache &#125;)</span>
      </div>
      <Badge tone={online ? 'success' : 'danger'} dot>浏览器网络 {online ? 'online' : 'offline'}</Badge>
    </header>

    <div class="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:max-w-[520px]">
      <label class="flex flex-col gap-1.5">
        <span class={fieldLabelClass}>cache.maxEntries</span>
        <input class={inputClass} type="number" bind:value={maxEntries} min="0" step="1" placeholder="256" />
      </label>
      <label class="flex flex-col gap-1.5">
        <span class={fieldLabelClass}>cache.maxBytes</span>
        <input class={inputClass} type="number" bind:value={maxBytes} min="0" step="1" placeholder="33554432" />
      </label>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Button variant="primary" onclick={applyCache} disabled={!dirty}>应用并重建实例</Button>
      <span class="text-[12px] text-muted-foreground">留空 = SDK 默认（256 条 / 32 MiB）；0 = 关闭本地留存。</span>
    </div>

    {#if cacheError}
      <p class="text-[12px] text-destructive">{cacheError}</p>
    {/if}

    <div class="rounded-[8px] border border-border bg-muted/40 px-3 py-2.5">
      <p class="text-[12.5px] text-muted-foreground">
        只接受留空或非负整数；容量是构造参数，改完必须点「应用并重建实例」。探测用「工作台」页的 get / getSWR，离线回退与 tab 隔离的演示步骤见项目 README。
      </p>
    </div>
  </div>
</section>
