<script lang="ts">
  import { client } from '../lib/client.svelte';
  import { describeError, describeValue, log } from '../lib/log';

  let sid = $state('counter');
  let value = $state('2026');
  let busy = $state(false);

  // 订阅演示：单独观察变更推送（订阅/变更后的刷新结果都会回调；有订阅时缓存会被刷新为新值）。
  let swrStop = $state<(() => void) | null>(null);
  let swrSubscribedSid = $state('');
  let swrPushed = $state('');

  async function run(name: string, fn: () => Promise<string>): Promise<void> {
    if (!client.sync || busy) return;
    busy = true;
    try {
      log('op', `${name}(sid=${JSON.stringify(sid)})`);
      const summary = await fn();
      log('ok', `${name} → ${summary}`);
    } catch (error) {
      log('err', `${name}: ${describeError(error)}`);
    } finally {
      busy = false;
    }
  }

  function get(): void {
    void run('get', async () => {
      const startedAt = performance.now();
      const result = await client.sync!.get(sid);
      return `${describeValue(result)}（${Math.round(performance.now() - startedAt)}ms，走网络）`;
    });
  }

  function getSWR(): void {
    void run('getSWR', async () => {
      const startedAt = performance.now();
      const result = await client.sync!.getSWR(sid);
      const ms = Math.round(performance.now() - startedAt);
      return `${describeValue(result)}（${ms}ms，可能为缓存旧值；后台刷新完成后再次读取即为新值）`;
    });
  }

  function put(): void {
    void run('put', async () => {
      await client.sync!.put(sid, value);
      return `写入 ${new TextEncoder().encode(value).length} B`;
    });
  }

  function del(): void {
    void run('delete', async () => {
      await client.sync!.delete(sid);
      return '已删除（幂等）';
    });
  }

  function putConditional(): void {
    void run('putConditional', async () => {
      let calls = 0;
      let lastAttempts = 0;
      await client.sync!.putConditional(sid, (old, attempts) => {
        calls += 1;
        lastAttempts = attempts;
        log(
          'event',
          `merge 回调 #${calls}: old=${describeValue(old === null ? null : typeof old === 'string' ? new TextEncoder().encode(old) : old)}, attempts=${attempts}`,
        );
        return value;
      });
      return `回调 ${calls} 次，冲突 ${lastAttempts} 次`;
    });
  }

  function deleteConditional(): void {
    void run('deleteConditional', async () => {
      let calls = 0;
      await client.sync!.deleteConditional(sid, (old, attempts) => {
        calls += 1;
        log('event', `predicate 回调 #${calls}: old 存在=${old !== null}, attempts=${attempts} → true`);
        return true;
      });
      return `回调 ${calls} 次`;
    });
  }

  function swrSubscribe(): void {
    const sync = client.sync;
    const key = sid.trim();
    if (!sync || swrStop || !key) return;
    swrPushed = '(等待推送)';
    const stop = sync.subscribe(key, (pushed) => {
      swrPushed = describeValue(pushed);
      log('push', `subscribe(${key}) 回调: ${swrPushed}`);
    });
    swrStop = stop;
    swrSubscribedSid = key;
    log('op', `subscribe(${JSON.stringify(key)}) — 观察该 sid 的推送`);
  }

  function swrUnsubscribe(): void {
    if (!swrStop) return;
    swrStop();
    log('op', `unsubscribe(${swrSubscribedSid})`);
    swrStop = null;
    swrSubscribedSid = '';
  }

  // 实例重建或组件卸载（登出后面板卸载；logout 只清 token、不替换 sync）时都要退订。
  $effect(() => {
    const sync = client.sync;
    if (!sync) return;
    return () => swrUnsubscribe();
  });
</script>

<section class="panel">
  <h2>单 slot 读写（v1 读契约：get 透传 / getSWR 显式 stale-while-revalidate）</h2>
  <div class="row">
    <label style="min-width: 160px;">sid <input bind:value={sid} /></label>
    <label style="flex: 1; min-width: 240px;">
      值（UTF-8 文本）
      <textarea rows="2" bind:value></textarea>
    </label>
  </div>
  <div class="row" style="margin-top: 10px;">
    <button onclick={get} disabled={busy}>get（透传网络读）</button>
    <button onclick={getSWR} disabled={busy}>getSWR（显式 SWR）</button>
    <button onclick={put} disabled={busy}>put（盲写 LWW）</button>
    <button class="secondary" onclick={del} disabled={busy}>delete</button>
    <button onclick={putConditional} disabled={busy}>putConditional（乐观合并）</button>
    <button class="secondary" onclick={deleteConditional} disabled={busy}>deleteConditional</button>
  </div>
  <div class="row" style="margin-top: 10px;">
    <span class="muted">订阅本 sid（观察变更 / 刷新推送）：</span>
    {#if swrStop}
      <span class="muted">已订阅 <code>{swrSubscribedSid}</code>，最近推送：<code>{swrPushed}</code></span>
      <button class="secondary" onclick={swrUnsubscribe}>退订</button>
    {:else}
      <button class="secondary" onclick={swrSubscribe} disabled={!client.sync}>订阅本 sid</button>
    {/if}
  </div>
  <p class="muted" style="margin-bottom: 0;">
    v1 读契约：<code>get</code> 是透传读，直连网络，仅在 <code>NetworkError</code>（断网等）时回退本地缓存，无缓存则抛
    <code>NetworkError</code>；<code>getSWR</code> 是显式 stale-while-revalidate：命中缓存立即返回当前缓存值并在后台刷新，
    刷新结果写回缓存后，再次读取（get/getSWR）才能拿到新值，也会推给该 sid 的订阅者。演示顺序：先在线对同一 sid 读一次建立旧缓存 →
    在另一端改写 → 保持<strong>未订阅</strong>的本端立刻点 <code>getSWR</code>：本次立即返回旧值，稍后再次点 getSWR/get 即为新值。
    已订阅本 sid 时，订阅本身和每次推送都会先把缓存刷新为新值，因此收到推送后 getSWR 返回的已是新值，不再有「先旧后新」；
    想看 stale 效果请先退订并等另一端再次改写。条件写的 merge 回调固定返回上方文本框的值；每次 412 冲突重试都会在日志里显示回调重跑与
    attempts 递增。
  </p>
</section>
