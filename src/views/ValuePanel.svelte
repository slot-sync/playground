<script lang="ts">
  import { client } from '../lib/client.svelte';
  import { describeError, describeValue, log } from '../lib/log';

  let sid = $state('counter');
  let value = $state('2026');
  let busy = $state(false);

  // getSWR 演示：面板内自己订阅同一 sid，观察「先回缓存值，后台刷新的新值经推送到达」。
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
      return `${describeValue(result)}（${ms}ms，可能为缓存旧值；后台刷新的新值经 subscribe 推送）`;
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
      log('push', `getSWR 后台刷新到达 subscribe(${key}): ${swrPushed}`);
    });
    swrStop = stop;
    swrSubscribedSid = key;
    log('op', `subscribe(${JSON.stringify(key)}) — 用于观察 getSWR 后台刷新`);
  }

  function swrUnsubscribe(): void {
    if (!swrStop) return;
    swrStop();
    log('op', `unsubscribe(${swrSubscribedSid})`);
    swrStop = null;
    swrSubscribedSid = '';
  }

  // 实例重建/登出时退订，避免旧实例订阅泄漏。
  $effect(() => {
    const sync = client.sync;
    return () => {
      if (sync !== client.sync) swrUnsubscribe();
    };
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
    <span class="muted">getSWR 演示：</span>
    {#if swrStop}
      <span class="muted">已订阅 <code>{swrSubscribedSid}</code>，最近推送：<code>{swrPushed}</code></span>
      <button class="secondary" onclick={swrUnsubscribe}>退订</button>
    {:else}
      <button class="secondary" onclick={swrSubscribe} disabled={!client.sync}>订阅本 sid</button>
    {/if}
  </div>
  <p class="muted" style="margin-bottom: 0;">
    v1 读契约：<code>get</code> 是透传读，直连网络，仅在 <code>NetworkError</code>（断网等）时回退本地缓存，无缓存则抛
    <code>NetworkError</code>；<code>getSWR</code> 是显式 stale-while-revalidate，命中缓存立即返回旧值并在后台刷新，新值经
    <code>subscribe</code> 推送到达。演示顺序：在另一端改写同一 sid → 本端先点「订阅本 sid」再点
    <code>getSWR</code>：立即返回的是缓存旧值，日志随后出现「getSWR 后台刷新到达」推送行即为新值。条件写的
    merge 回调固定返回上方文本框的值；每次 412 冲突重试都会在日志里显示回调重跑与 attempts 递增。
  </p>
</section>
