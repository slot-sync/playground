<script lang="ts">
  import Button from '../lib/components/Button.svelte';
  import { client } from '../lib/client.svelte';
  import { describeValue } from '../lib/format';
  import { describeError, note } from '../lib/log.svelte';
  import { fieldLabelClass, hintClass, monoInputClass } from '../lib/styles';

  interface SubEntry {
    sid: string;
    stop: () => void;
    last: string;
  }

  let sid = $state('demo');
  let subs = $state<SubEntry[]>([]);

  function add(): void {
    const sync = client.sync;
    const key = sid.trim();
    if (!sync || !key || subs.some((entry) => entry.sid === key)) return;
    try {
      const stop = sync.subscribe(key, (value) => {
        const text = describeValue(value);
        note({
          type: 'event',
          method: 'change',
          status: 'PUSH',
          summary: `${key} 收到变更推送`,
          response: text,
        });
        subs = subs.map((entry) => (entry.sid === key ? { ...entry, last: text } : entry));
      });
      subs = [...subs, { sid: key, stop, last: '(等待变更)' }];
      note({
        type: 'event',
        method: 'subscribe',
        status: 'READY',
        summary: `已订阅 ${key}（用另一浏览器/设备写同一 slot 可看推送）`,
        request: { sid: key },
      });
    } catch (error) {
      note({ type: 'error', method: 'subscribe', status: 'ERROR', ok: false, summary: describeError(error) });
    }
  }

  function remove(entry: SubEntry): void {
    entry.stop();
    subs = subs.filter((item) => item.sid !== entry.sid);
    note({ type: 'op', method: 'unsubscribe', status: 'OK', summary: `已退订 ${entry.sid}` });
  }

  // 实例重建或组件卸载（登出后面板卸载；logout 只清 token、不替换 sync）时都要退订，避免订阅泄漏。
  $effect(() => {
    const sync = client.sync;
    if (!sync) return;
    return () => {
      for (const entry of subs) entry.stop();
      subs = [];
    };
  });
</script>

<section class="rounded-[10px] border border-border bg-card text-card-foreground" aria-labelledby="sub-title">
  <div class="flex flex-col gap-3 p-4 sm:p-[18px]">
    <header class="flex flex-wrap items-baseline gap-2">
      <h2 class="text-[14px] font-semibold" id="sub-title">订阅</h2>
      <span class="font-mono text-[11.5px] text-muted-foreground">sync.subscribe(sid, listener)</span>
    </header>

    <div class="flex flex-wrap items-end gap-2">
      <label class="flex min-w-[200px] flex-1 flex-col gap-1.5">
        <span class={fieldLabelClass}>Slot（sid）</span>
        <input
          class={monoInputClass}
          type="text"
          bind:value={sid}
          spellcheck="false"
          autocomplete="off"
          autocapitalize="off"
        />
      </label>
      <Button variant="primary" disabled={!client.sync} onclick={add}>订阅</Button>
    </div>

    {#if subs.length === 0}
      <p class="rounded-[8px] border border-dashed border-border px-3 py-6 text-center text-[12px] text-muted-foreground">
        还没有订阅：填一个 sid 点订阅，再用另一台设备写这个 slot 看推送；订阅期间该 sid 的 getSWR 会先收到推送的新值。
      </p>
    {:else}
      <div class="overflow-x-auto rounded-[8px] border border-border">
        <table class="w-full text-left text-[12.5px]">
          <thead class="text-[11.5px] text-muted-foreground">
            <tr class="border-b border-border">
              <th class="px-2.5 py-1.5 font-medium">sid</th>
              <th class="px-2.5 py-1.5 font-medium">最近回调</th>
              <th class="px-2.5 py-1.5 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {#each subs as entry (entry.sid)}
              <tr class="border-b border-border last:border-b-0">
                <td class="px-2.5 py-1.5 font-mono text-[12px]">{entry.sid}</td>
                <td class="max-w-[360px] truncate px-2.5 py-1.5 font-mono text-[12px] text-muted-foreground" title={entry.last}>
                  {entry.last}
                </td>
                <td class="px-2.5 py-1.5 text-right">
                  <Button size="xs" variant="secondary" onclick={() => remove(entry)}>退订</Button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}

    <p class={hintClass}>
      订阅走 list 对账 + 变更推送；每收到变更会刷新本地缓存并回调，回调和推送都会进右侧操作日志。
    </p>
  </div>
</section>
