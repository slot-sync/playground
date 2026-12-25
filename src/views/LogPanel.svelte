<script lang="ts">
  import { clearLog, logEntries, subscribeLog, type LogEntry } from '../lib/log';

  let entries = $state<readonly LogEntry[]>(logEntries());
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

<section class="panel">
  <div class="row" style="justify-content: space-between;">
    <h2 style="margin: 0;">操作日志</h2>
    <button class="secondary" onclick={clearLog}>清空</button>
  </div>
  <div style="max-height: 320px; overflow: auto; margin: 8px 0 0; font-family: var(--mono); font-size: 12px; white-space: pre-wrap;">
    {#each entries as entry (entry.id)}
      <div style="color: {colors[entry.kind]}">[{entry.time}] {entry.kind.toUpperCase().padEnd(5)} {entry.text}</div>
    {/each}
  </div>
</section>