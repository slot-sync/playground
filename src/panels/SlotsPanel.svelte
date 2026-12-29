<script lang="ts">
  import type { SlotMeta } from '@slot-sync/slotsyncjs';
  import Button from '../lib/components/Button.svelte';
  import { apiList } from '../lib/api';
  import { client } from '../lib/client.svelte';
  import { fieldLabelClass, hintClass, inputClass } from '../lib/styles';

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
      const from = Math.max(0, Math.trunc(start));
      const to = Math.max(0, Math.trunc(end));
      const result = await apiList(sync, { start: from, end: to });
      total = result.total;
      slots = result.slots;
    } catch {
      // 已进日志
    } finally {
      busy = false;
    }
  }

  async function countOnly(): Promise<void> {
    const sync = client.sync;
    if (!sync) return;
    busy = true;
    try {
      const result = await apiList(sync, null);
      total = result.total;
      slots = [];
    } catch {
      // 已进日志
    } finally {
      busy = false;
    }
  }
</script>

<section class="rounded-[10px] border border-border bg-card text-card-foreground" aria-labelledby="slots-title">
  <div class="flex flex-col gap-3 p-4 sm:p-[18px]">
    <header class="flex flex-wrap items-baseline gap-2">
      <h2 class="text-[14px] font-semibold" id="slots-title">slot 列表</h2>
      <span class="font-mono text-[11.5px] text-muted-foreground">sync.list(&#123; start, end &#125;)</span>
    </header>
    <p class={hintClass}>分页区间 [start, end)，sid 字典序；不传区间只取 total。</p>

    <div class="flex flex-wrap items-end gap-2">
      <label class="flex w-[110px] flex-col gap-1.5">
        <span class={fieldLabelClass}>start</span>
        <input class={inputClass} type="number" bind:value={start} min="0" />
      </label>
      <label class="flex w-[110px] flex-col gap-1.5">
        <span class={fieldLabelClass}>end</span>
        <input class={inputClass} type="number" bind:value={end} min="0" />
      </label>
      <Button variant="primary" disabled={busy || !client.sync} onclick={() => void refresh()}>拉取本页</Button>
      <Button variant="secondary" disabled={busy || !client.sync} onclick={() => void countOnly()}>只取 total</Button>
      {#if total !== null}
        <span class="ml-1 text-[12.5px] text-muted-foreground">total = <span class="font-mono">{total}</span></span>
      {/if}
    </div>

    {#if slots.length > 0}
      <div class="overflow-x-auto rounded-[8px] border border-border">
        <table class="w-full text-left text-[12.5px]">
          <thead class="text-[11.5px] text-muted-foreground">
            <tr class="border-b border-border">
              <th class="px-2.5 py-1.5 font-medium">sid</th>
              <th class="px-2.5 py-1.5 font-medium">incarnation</th>
              <th class="px-2.5 py-1.5 font-medium">version</th>
              <th class="px-2.5 py-1.5 font-medium">size</th>
              <th class="px-2.5 py-1.5 font-medium">updated_at</th>
            </tr>
          </thead>
          <tbody>
            {#each slots as slot (slot.sid)}
              <tr class="border-b border-border last:border-b-0">
                <td class="px-2.5 py-1.5 font-mono text-[12px]">{slot.sid}</td>
                <td class="px-2.5 py-1.5 font-mono text-[12px]">{slot.incarnation}</td>
                <td class="px-2.5 py-1.5 font-mono text-[12px]">{slot.version}</td>
                <td class="px-2.5 py-1.5 font-mono text-[12px]">{slot.size} B</td>
                <td class="px-2.5 py-1.5 font-mono text-[11.5px] text-muted-foreground">{slot.updated_at}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
</section>
