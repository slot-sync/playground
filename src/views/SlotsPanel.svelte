<script lang="ts">
  import type { SlotMeta } from '@slot-sync/slotsyncjs';
  import { client } from '../lib/client.svelte';
  import { describeError, log } from '../lib/log';

  let start = $state(0);
  let end = $state(50);
  let total = $state<number | null>(null);
  let slots = $state<SlotMeta[]>([]);
  let busy = $state(false);

  async function refresh(): Promise<void> {
    const sync = client.sync;
    if (!sync) return;
    busy = true;
    try {
      log('op', `list({start: ${start}, end: ${end}})`);
      const result = await sync.list({ start, end });
      total = result.total;
      slots = result.slots;
      log('ok', `list → total=${result.total}, 本页 ${result.slots.length} 条`);
    } catch (error) {
      log('err', `list: ${describeError(error)}`);
    } finally {
      busy = false;
    }
  }

  async function countOnly(): Promise<void> {
    const sync = client.sync;
    if (!sync) return;
    try {
      log('op', 'list()（缺省 range，只取 total）');
      const result = await sync.list();
      total = result.total;
      log('ok', `total=${result.total}`);
    } catch (error) {
      log('err', `list: ${describeError(error)}`);
    }
  }
</script>

<section class="panel">
  <h2>slot 列表（分页 [start, end)，sid 字典序）</h2>
  <div class="row">
    <label>start <input type="number" bind:value={start} min="0" style="width: 90px;" /></label>
    <label>end <input type="number" bind:value={end} min="0" style="width: 90px;" /></label>
    <button onclick={refresh} disabled={busy}>拉取本页</button>
    <button class="secondary" onclick={countOnly}>只取 total</button>
    {#if total !== null}<span class="muted">total = {total}</span>{/if}
  </div>
  {#if slots.length > 0}
    <table style="margin-top: 10px;">
      <thead>
        <tr><th>sid</th><th>incarnation</th><th>version</th><th>size</th><th>updated_at</th></tr>
      </thead>
      <tbody>
        {#each slots as slot (slot.sid)}
          <tr>
            <td><code>{slot.sid}</code></td>
            <td>{slot.incarnation}</td>
            <td>{slot.version}</td>
            <td>{slot.size} B</td>
            <td class="muted">{slot.updated_at}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</section>