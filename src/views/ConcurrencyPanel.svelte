<script lang="ts">
  import { ConvergedError } from '@slot-sync/slotsyncjs';
  import { client } from '../lib/client.svelte';
  import { describeError, log } from '../lib/log';

  let sid = $state('counter');
  let writers = $state(5);
  let rounds = $state(3);
  let jitterMs = $state(50);
  let running = $state(false);
  let progress = $state(0);
  let result = $state<{
    mode: string;
    expected: number;
    actual: number;
    lost: number;
    conflicts: number;
    callbackCalls: number;
    elapsedMs: number;
  } | null>(null);

  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  function toBytes(old: string | Uint8Array | null): Uint8Array | null {
    if (old === null) return null;
    return typeof old === 'string' ? encoder.encode(old) : old;
  }

  function parseCounter(value: Uint8Array | null): number {
    if (value === null) return 0;
    const n = Number(decoder.decode(value));
    return Number.isFinite(n) ? n : 0;
  }

  /** 网络读当前计数：merge 抛 ConvergedError = 只读不写（putConditional 内部是网络 GET）。 */
  async function readCounter(): Promise<number> {
    let current = 0;
    await client.sync!.putConditional(sid, (old) => {
      current = parseCounter(toBytes(old));
      throw new ConvergedError();
    });
    return current;
  }

  async function experiment(mode: 'blind' | 'conditional'): Promise<void> {
    const sync = client.sync;
    if (!sync || running) return;
    running = true;
    result = null;
    progress = 0;
    const n = Math.max(1, Math.min(50, writers));
    const r = Math.max(1, Math.min(50, rounds));
    const label = mode === 'blind' ? '盲写 LWW' : 'putConditional';
    try {
      await sync.put(sid, '0');
      log('op', `并发实验开始：${label}，${n} 个并发写者 × ${r} 轮，sid=${sid}，计数重置为 0`);
      const startedAt = performance.now();
      let conflicts = 0;
      let callbackCalls = 0;
      let completed = 0;

      const tasks: Promise<void>[] = [];
      for (let w = 0; w < n; w++) {
        tasks.push(
          (async () => {
            for (let i = 0; i < r; i++) {
              if (mode === 'blind') {
                // 经典 lost-update：网络读旧值 → +1 → 盲写。并发下互相覆盖。
                const old = await readCounter();
                await sync.put(sid, String(old + 1));
              } else {
                await sync.putConditional(
                  sid,
                  (old, attempts) => {
                    callbackCalls += 1;
                    if (attempts > 0) {
                      conflicts += 1;
                      log(
                        'event',
                        `412 冲突重跑：sid=${sid}, attempts=${attempts}, old=${parseCounter(toBytes(old))}`,
                      );
                    }
                    return String(parseCounter(toBytes(old)) + 1);
                  },
                  { conflictJitterMs: jitterMs },
                );
              }
              completed += 1;
              progress = completed;
            }
          })(),
        );
      }
      await Promise.all(tasks);
      const elapsedMs = Math.round(performance.now() - startedAt);
      const actual = await readCounter();
      const expected = n * r;
      result = {
        mode: label,
        expected,
        actual,
        lost: expected - actual,
        conflicts,
        callbackCalls,
        elapsedMs,
      };
      log(
        expected - actual === 0 ? 'ok' : 'err',
        `${label} 完成：期望 ${expected}，实际 ${actual}，丢失 ${expected - actual}，耗时 ${elapsedMs}ms` +
          (mode === 'conditional'
            ? `，merge 回调 ${callbackCalls} 次（其中 412 重跑 ${conflicts} 次）`
            : ''),
      );
    } catch (error) {
      log('err', `并发实验: ${describeError(error)}`);
    } finally {
      running = false;
    }
  }
</script>

<section class="panel">
  <h2>并发写实验（复现 lost-update 与条件写收敛）</h2>
  <div class="row">
    <label>sid <input bind:value={sid} style="width: 140px;" /></label>
    <label>并发写者 <input type="number" bind:value={writers} min="1" max="50" style="width: 80px;" /></label>
    <label>每人轮数 <input type="number" bind:value={rounds} min="1" max="50" style="width: 80px;" /></label>
    <label>冲突抖动(ms) <input type="number" bind:value={jitterMs} min="0" max="1000" style="width: 90px;" /></label>
    <button class="secondary" onclick={() => experiment('blind')} disabled={running}>
      盲写 LWW（预期丢更新）
    </button>
    <button onclick={() => experiment('conditional')} disabled={running}>
      putConditional（预期零丢失）
    </button>
  </div>
  {#if running}
    <p class="muted">实验进行中… {progress} / {Math.max(1, Math.min(50, writers)) * Math.max(1, Math.min(50, rounds))} 轮完成（条件写冲突多时较慢，412 重跑见日志）</p>
  {/if}
  {#if result}
    <table style="margin-top: 10px;">
      <thead>
        <tr><th>模式</th><th>期望计数</th><th>实际计数</th><th>丢失更新</th><th>412 重跑</th><th>耗时</th></tr>
      </thead>
      <tbody>
        <tr>
          <td>{result.mode}</td>
          <td>{result.expected}</td>
          <td>{result.actual}</td>
          <td style="color: {result.lost ? 'var(--err)' : 'var(--ok)'};">{result.lost}</td>
          <td>{result.mode === 'putConditional' ? result.conflicts : '—'}</td>
          <td>{result.elapsedMs}ms</td>
        </tr>
      </tbody>
    </table>
  {/if}
  <p class="muted" style="margin-bottom: 0;">
    每个写者循环「网络读计数 → +1 → 写回」。盲写读后 put（LWW，服务端不检测冲突，并发覆盖即丢更新，D6
    已知脆弱点）；条件写走 putConditional（If-Match 前提，412 自动重读重跑 merge）。两种模式的读都走
    网络（绕过 SWR 缓存），对比公平。条件写收到 412 后按 SDK 的
    conflictJitterMs 在 0–{jitterMs}ms 内随机等待再重试，打散羊群效应（SDK 默认 50ms，传 0 关掉）；盲写不走重试循环，不受其影响。条件写的冲突重试设计上不封顶（由回调抛
    <code>ConvergedError</code> 收尾），高并发下总请求量随写者数平方增长，会触发用户级限流退避（429）——
    表现为实验变慢而非卡死，规模取小一些更合适。
  </p>
</section>