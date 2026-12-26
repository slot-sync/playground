<script lang="ts">
  import { client } from '../lib/client.svelte';
  import { describeError, describeValue, log } from '../lib/log';

  let sid = $state('demo');
  let subs = $state<{ sid: string; stop: () => void; last: string }[]>([]);

  function add(): void {
    const sync = client.sync;
    const key = sid.trim();
    if (!sync || !key || subs.some((s) => s.sid === key)) return;
    try {
      log('op', `subscribe(${JSON.stringify(key)})`);
      const stop = sync.subscribe(key, (value) => {
        const text = describeValue(value);
        log('push', `subscribe(${key}) 回调: ${text}`);
        subs = subs.map((s) => (s.sid === key ? { ...s, last: text } : s));
      });
      subs = [...subs, { sid: key, stop, last: '(等待变更)' }];
    } catch (error) {
      log('err', `subscribe: ${describeError(error)}`);
    }
  }

  function remove(entry: { sid: string; stop: () => void }): void {
    entry.stop();
    subs = subs.filter((s) => s.sid !== entry.sid);
    log('op', `unsubscribe(${entry.sid})`);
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

<section class="panel">
  <h2>订阅（变更流 + 条件读；用另一浏览器/设备/profile 写同一 slot 可看推送）</h2>
  <div class="row">
    <label>sid <input bind:value={sid} /></label>
    <button onclick={add}>订阅</button>
  </div>
  {#if subs.length > 0}
    <table style="margin-top: 10px;">
      <thead>
        <tr><th>sid</th><th>最近回调</th><th></th></tr>
      </thead>
      <tbody>
        {#each subs as entry (entry.sid)}
          <tr>
            <td><code>{entry.sid}</code></td>
            <td><code>{entry.last}</code></td>
            <td><button class="secondary" onclick={() => remove(entry)}>退订</button></td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</section>
