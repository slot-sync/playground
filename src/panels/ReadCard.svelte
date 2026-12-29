<script lang="ts">
  import Badge from '../lib/components/Badge.svelte';
  import Button from '../lib/components/Button.svelte';
  import CodeBlock from '../lib/components/CodeBlock.svelte';
  import CopyButton from '../lib/components/CopyButton.svelte';
  import { apiGet, apiGetSWR } from '../lib/api';
  import { client } from '../lib/client.svelte';
  import { viewValue } from '../lib/format';
  import { fieldLabelClass, hintClass, monoInputClass } from '../lib/styles';
  import { formatAgo } from '../lib/utils';
  import { workbench } from '../lib/workbench.svelte';

  let now = $state(Date.now());

  $effect(() => {
    const timer = setInterval(() => {
      now = Date.now();
    }, 1000);
    return () => clearInterval(timer);
  });

  const view = $derived(viewValue(workbench.value));
  const langLabel = $derived(
    view.kind === 'json'
      ? 'JSON'
      : view.kind === 'text'
        ? '文本'
        : view.kind === 'bytes'
          ? '二进制'
          : '空',
  );

  async function read(mode: 'get' | 'getSWR'): Promise<void> {
    const sync = client.sync;
    if (!sync || workbench.busy) return;
    workbench.busy = true;
    try {
      const sid = workbench.sid;
      const value = mode === 'get' ? await apiGet(sync, sid) : await apiGetSWR(sync, sid);
      workbench.value = value;
      workbench.valueSid = sid;
      workbench.source = mode === 'get' ? 'network' : 'swr';
      workbench.readAt = Date.now();
    } catch {
      // track 已记录错误行；界面保留上一次成功的值与时间
    } finally {
      workbench.busy = false;
    }
  }
</script>

<section class="rounded-[10px] border border-border bg-card text-card-foreground" aria-labelledby="read-title">
  <div class="flex flex-col gap-3 p-4 sm:p-[18px]">
    <header class="flex flex-wrap items-start justify-between gap-2">
      <div class="flex items-baseline gap-2">
        <h2 class="text-[14px] font-semibold" id="read-title">读取</h2>
        <span class="font-mono text-[11.5px] text-muted-foreground">sync.get(sid)</span>
      </div>
      {#if workbench.readAt}
        <div class="flex items-center gap-2">
          <Badge tone="success" dot>已同步</Badge>
          <span class="text-[11.5px] text-muted-foreground">{formatAgo(workbench.readAt, now)}</span>
        </div>
      {/if}
    </header>

    <div class="flex flex-col gap-1.5">
      <label class={fieldLabelClass} for="read-slot">Slot（sid）</label>
      <input
        id="read-slot"
        class={`${monoInputClass} sm:max-w-[420px]`}
        type="text"
        bind:value={workbench.sid}
        spellcheck="false"
        autocomplete="off"
        autocapitalize="off"
      />
      <p class="text-[11.5px] text-muted-foreground">sid 是单个路径段，不要含 / ? # % 等 URL 保留字符</p>
    </div>

    <div class="overflow-hidden rounded-[8px] border border-code-border bg-code-bg">
      <div class="flex items-center justify-between gap-2 border-b border-code-border px-3 py-1.5">
        <div class="flex items-center gap-2">
          <span class="text-[11.5px] font-medium text-muted-foreground">当前值</span>
          <span class="rounded-[4px] border border-border px-1.5 font-mono text-[10px] leading-[16px] text-muted-foreground">
            {langLabel}
          </span>
          {#if workbench.valueSid && workbench.valueSid !== workbench.sid}
            <span class="text-[11px] text-muted-foreground">来自 {workbench.valueSid}</span>
          {/if}
        </div>
        {#if view.kind === 'json' || view.kind === 'text' || view.kind === 'bytes'}
          <CopyButton text={view.text} label="复制" />
        {/if}
      </div>
      {#if view.kind === 'unread'}
        <p class="px-3 py-6 text-center text-[12px] text-muted-foreground">尚未读取：点下面的 get 或 getSWR</p>
      {:else if view.kind === 'absent'}
        <p class="px-3 py-2.5 font-mono text-[12px] text-muted-foreground">（不存在/已删除）</p>
      {:else if view.kind === 'json'}
        <CodeBlock code={view.text} lang="json" />
      {:else}
        <CodeBlock code={view.text} lang="text" />
      {/if}
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Button variant="primary" disabled={workbench.busy || !client.sync} onclick={() => void read('get')}>
        get 网络读
      </Button>
      <Button variant="secondary" disabled={workbench.busy || !client.sync} onclick={() => void read('getSWR')}>
        getSWR 读缓存
      </Button>
    </div>
    <p class={hintClass}>
      get 直连网关读取最新值；getSWR 先立即返回本地缓存，再在后台刷新（stale-while-revalidate）。
    </p>
  </div>
</section>
