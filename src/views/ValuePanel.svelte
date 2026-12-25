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
    void run('get', async () => describeValue(await client.sync!.get(sid)));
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
  <h2>单 slot 读写（get 为 stale-while-revalidate）</h2>
  <div class="row">
    <label style="min-width: 160px;">sid <input bind:value={sid} /></label>
    <label style="flex: 1; min-width: 240px;">
      值（UTF-8 文本）
      <textarea rows="2" bind:value></textarea>
    </label>
  </div>
  <div class="row" style="margin-top: 10px;">
    <button onclick={get} disabled={busy}>get</button>
    <button onclick={put} disabled={busy}>put（盲写 LWW）</button>
    <button class="secondary" onclick={del} disabled={busy}>delete</button>
    <button onclick={putConditional} disabled={busy}>putConditional（乐观合并）</button>
    <button class="secondary" onclick={deleteConditional} disabled={busy}>deleteConditional</button>
  </div>
  <p class="muted" style="margin-bottom: 0;">
    条件写的 merge 回调固定返回上方文本框的值；每次 412 冲突重试都会在日志里显示回调重跑与
    attempts 递增。
  </p>
</section>