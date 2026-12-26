<script lang="ts">
  import { clearLog, logEntries, subscribeLog, type LogEntry } from '../lib/log';

  let entries = $state<readonly LogEntry[]>(logEntries());
  let collapsed = $state(false);
  const stop = subscribeLog(() => {
    entries = logEntries();
  });
  $effect(() => stop);

  const colors: Record<LogEntry['kind'], string> = {
    op: 'var(--muted)',
    ok: 'var(--ok)',
    err: 'var(--err)',
    event: 'var(--accent)',
    push: 'var(--accent)',
  };
</script>

<section class="panel log-panel">
  <div class="log-head">
    <h2 style="margin: 0;">操作日志 <span class="muted">（{entries.length} 条，最新在上）</span></h2>
    <div class="log-actions">
      <button class="secondary" onclick={() => (collapsed = !collapsed)} aria-expanded={!collapsed}>
        {collapsed ? '展开' : '收起'}
      </button>
      <button class="secondary" onclick={clearLog}>清空</button>
    </div>
  </div>
  {#if !collapsed}
    <div class="log-scroll">
      {#if entries.length === 0}
        <span class="muted">（暂无日志）</span>
      {/if}
      {#each entries as entry (entry.id)}
        <div style="color: {colors[entry.kind]}">[{entry.time}] {entry.kind.toUpperCase().padEnd(5)} {entry.text}</div>
      {/each}
    </div>
  {/if}
</section>
