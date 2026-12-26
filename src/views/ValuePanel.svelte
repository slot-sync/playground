<script lang="ts">
  import { client } from '../lib/client.svelte';
  import { describeError, describeValue, log } from '../lib/log';

  let sid = $state('counter');
  let value = $state('2026');
  let busy = $state(false);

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
      return `${describeValue(result)}（${Math.round(performance.now() - startedAt)}ms）`;
    });
  }

  function getSWR(): void {
    void run('getSWR', async () => {
      const startedAt = performance.now();
      const result = await client.sync!.getSWR(sid);
      const ms = Math.round(performance.now() - startedAt);
      return `${describeValue(result)}（${ms}ms，可能为缓存旧值）`;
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

</script>

<section class="panel">
  <h2>单 slot 读写（get 透传 / getSWR 显式 SWR）</h2>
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
  <p class="muted" style="margin-bottom: 0;">
    <code>get</code> 透传读，断网才回退缓存；<code>getSWR</code> 先回缓存值、后台刷新后再读即新值。merge 回调固定返回文本框的值，412
    重跑见日志。语义细节与演示步骤见 README。
  </p>
</section>
