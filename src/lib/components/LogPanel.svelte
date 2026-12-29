<script lang="ts">
  import { ChevronRight, Search, Terminal } from '@lucide/svelte';
  import CopyButton from './CopyButton.svelte';
  import Button from './Button.svelte';
  import { LOG_TYPE_LABELS, logs, type LogEntry, type LogType } from '../log.svelte';
  import { selectClass } from '../styles';
  import { cn, formatClock } from '../utils';

  let query = $state('');
  let typeFilter = $state<'all' | LogType>('all');
  let levelFilter = $state<'all' | 'ok' | 'error'>('all');
  /** 暂停跟随 = 冻结当前列表快照（新日志照记，但不再挤动你正在看的行）。 */
  let frozen = $state<LogEntry[] | null>(null);
  let expandedId = $state<number | null>(null);

  const paused = $derived(frozen !== null);
  const source = $derived(frozen ?? logs.entries);

  const visible = $derived.by(() => {
    const needle = query.trim().toLowerCase();
    return source.filter((entry) => {
      if (typeFilter !== 'all' && entry.type !== typeFilter) return false;
      if (levelFilter === 'ok' && !entry.ok) return false;
      if (levelFilter === 'error' && entry.ok) return false;
      if (needle) {
        const haystack = `${entry.method} ${entry.summary}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  });

  const TYPE_CLASS: Record<LogType, string> = {
    op: 'border-border bg-muted text-muted-foreground',
    event: 'border-primary-border bg-primary-bg text-primary',
    cache: 'border-info-border bg-info-bg text-info',
    error: 'border-danger-border bg-danger-bg text-destructive',
  };

  function statusClass(entry: LogEntry): string {
    if (!entry.ok) return 'border-danger-border bg-danger-bg text-destructive';
    if (entry.status === 'CACHE' || entry.status === 'SWR') {
      return 'border-info-border bg-info-bg text-info';
    }
    if (entry.status === 'OK') return 'border-success-border bg-success-bg text-success';
    return 'border-border bg-muted text-muted-foreground';
  }

  function togglePause(): void {
    frozen = frozen ? null : [...logs.entries];
  }

  function pretty(value: unknown): string {
    if (typeof value === 'string') return value;
    try {
      return JSON.stringify(value, null, 2) ?? String(value);
    } catch {
      return String(value);
    }
  }

  function toggleRow(id: number): void {
    expandedId = expandedId === id ? null : id;
  }

  function isError(entry: LogEntry): boolean {
    return !entry.ok || entry.type === 'error';
  }
</script>

<section class="flex flex-col overflow-hidden rounded-[10px] border border-border bg-card text-card-foreground" aria-labelledby="log-title">
  <div class="flex flex-col gap-2.5 px-3.5 pt-3 pb-2.5">
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <Terminal class="size-[15px] text-muted-foreground" aria-hidden="true" />
        <h2 class="text-[13.5px] font-semibold" id="log-title">操作日志</h2>
        <span class="text-[11.5px] text-muted-foreground">{visible.length} 条</span>
      </div>
      <div class="flex items-center gap-1">
        <Button size="xs" variant="ghost" onclick={togglePause} aria-pressed={paused}>
          {paused ? '继续跟随' : '暂停跟随'}
        </Button>
        <Button size="xs" variant="ghost" onclick={() => logs.clear()}>清空</Button>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      <label
        class="flex h-7 min-w-[140px] flex-1 items-center gap-1.5 rounded-[6px] border border-input bg-background px-2 transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/20"
      >
        <Search class="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          class="h-full min-w-0 flex-1 border-0 bg-transparent text-[12px] outline-none placeholder:text-muted-foreground/70"
          type="search"
          bind:value={query}
          placeholder="搜索方法或摘要"
          aria-label="搜索日志"
          spellcheck="false"
          autocomplete="off"
        />
      </label>
      <select class={cn(selectClass, 'w-[104px]')} bind:value={typeFilter} aria-label="按类型筛选">
        <option value="all">全部类型</option>
        <option value="op">操作</option>
        <option value="event">事件</option>
        <option value="cache">缓存</option>
        <option value="error">错误</option>
      </select>
      <select class={cn(selectClass, 'w-[92px]')} bind:value={levelFilter} aria-label="按级别筛选">
        <option value="all">全部级别</option>
        <option value="ok">正常</option>
        <option value="error">异常</option>
      </select>
    </div>
  </div>

  <div class="scroll-thin scroll-thin-webkit max-h-[calc(100vh-230px)] min-h-[220px] overflow-y-auto border-t border-border" role="log" aria-label="操作日志">
    {#if visible.length === 0}
      <p class="px-4 py-8 text-center text-[12px] text-muted-foreground">暂无日志</p>
    {/if}

    {#each visible as entry (entry.id)}
      <div class={cn('border-b border-border font-mono text-[12px] last:border-b-0', isError(entry) ? 'bg-danger-bg' : 'hover:bg-row-hover')}>
        <button
          type="button"
          class="block w-full appearance-none border-0 bg-transparent p-0 text-left text-inherit outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          aria-expanded={expandedId === entry.id}
          onclick={() => toggleRow(entry.id)}
        >
          <span class="grid grid-cols-[52px_34px_minmax(0,1fr)_56px_46px] items-center gap-x-1.5 px-3 pt-1.5">
            <span class={cn('text-[11px] text-muted-foreground', isError(entry) && 'text-destructive')}>{formatClock(entry.ts)}</span>
            <span class={cn('inline-flex h-[17px] items-center justify-center rounded-[4px] border px-1 text-[10px] font-semibold', TYPE_CLASS[entry.type])}>
              {LOG_TYPE_LABELS[entry.type]}
            </span>
            <span
              class={cn(
                'justify-self-start max-w-full truncate rounded-[4px] border px-1.5 text-[11px] leading-[1.45]',
                isError(entry) ? 'border-danger-border bg-transparent text-destructive' : 'border-border bg-muted text-foreground',
              )}
            >{entry.method}</span>
            <span class={cn('inline-flex h-[18px] min-w-[34px] items-center justify-center justify-self-center rounded-[4px] border px-1 text-[10.5px] font-semibold tracking-[0.02em]', statusClass(entry))}>
              {entry.status}
            </span>
            <span class={cn('text-right text-[11px] text-muted-foreground', isError(entry) && 'text-destructive')}>
              {entry.durationMs === null ? '—' : `${entry.durationMs} ms`}
            </span>
          </span>
          <span class="flex items-center gap-1.5 px-2.5 pt-0.5 pb-1.5">
            <span class={cn('flex-1 truncate text-[11px] text-muted-foreground', isError(entry) && 'text-destructive opacity-80')}>{entry.summary}</span>
            <ChevronRight
              class={cn('size-3 shrink-0 text-muted-foreground transition-transform', expandedId === entry.id && 'rotate-90')}
              aria-hidden="true"
            />
          </span>
        </button>

        {#if expandedId === entry.id}
          <div class="mx-3 mb-2 border-t border-dashed border-border pt-2">
            {#if entry.request !== undefined}
              <div class="mb-2">
                <div class="mb-1 flex items-center justify-between gap-2">
                  <span class="text-[10.5px] font-semibold tracking-[0.02em] text-muted-foreground">请求参数</span>
                  <CopyButton text={pretty(entry.request)} label="复制" class="h-[22px] px-1.5 text-[11px]" />
                </div>
                <pre class="scroll-thin max-h-[132px] overflow-auto rounded-[5px] border border-code-border bg-code-bg p-2 font-mono text-[10.5px] leading-[1.55] whitespace-pre">{pretty(entry.request)}</pre>
              </div>
            {/if}
            {#if entry.response !== undefined}
              <div class="mb-2">
                <div class="mb-1 flex items-center justify-between gap-2">
                  <span class="text-[10.5px] font-semibold tracking-[0.02em] text-muted-foreground">响应</span>
                  <CopyButton text={pretty(entry.response)} label="复制" class="h-[22px] px-1.5 text-[11px]" />
                </div>
                <pre class="scroll-thin max-h-[132px] overflow-auto rounded-[5px] border border-code-border bg-code-bg p-2 font-mono text-[10.5px] leading-[1.55] whitespace-pre">{pretty(entry.response)}</pre>
              </div>
            {/if}
            {#if entry.request === undefined && entry.response === undefined}
              <pre class="rounded-[5px] border border-code-border bg-code-bg p-2 font-mono text-[10.5px] leading-[1.55] whitespace-pre-wrap">{entry.summary}</pre>
            {/if}
          </div>
        {/if}
      </div>
    {/each}
  </div>
</section>
