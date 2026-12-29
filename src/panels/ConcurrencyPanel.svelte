<script lang="ts">
  import { ConvergedError } from '@slot-sync/slotsyncjs';
  import Button from '../lib/components/Button.svelte';
  import { client } from '../lib/client.svelte';
  import { describeError, note } from '../lib/log.svelte';
  import { fieldLabelClass, hintClass, inputClass, monoInputClass } from '../lib/styles';
  import { formatClock } from '../lib/utils';

  interface RunRecord {
    id: number;
    ts: number;
    mode: string;
    sid: string;
    writers: number;
    rounds: number;
    expected: number;
    actual: number;
    lost: number;
    conflicts: number;
    callbackCalls: number;
    elapsedMs: number;
  }

  interface RunningProgress {
    mode: string;
    sid: string;
    writers: number;
    rounds: number;
    done: number;
    total: number;
  }

  let sid = $state('counter');
  let writers = $state(5);
  let rounds = $state(3);
  let running = $state(false);
  /** 当前/最近一次进行中的进度；空闲时为 null。 */
  let active = $state<RunningProgress | null>(null);
  /** 每次完成的实验都追加在历史里（最新在上），跨实验、跨标签切换保留。 */
  let history = $state<RunRecord[]>([]);
  let nextRunId = 1;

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

  async function experiment(mode: 'blind' | 'conditional'): Promise<void> {
    const sync = client.sync;
    if (!sync || running) return;
    running = true;
    const n = Math.max(1, Math.min(50, writers));
    const r = Math.max(1, Math.min(50, rounds));
    const runSid = sid;
    const label = mode === 'blind' ? '盲写 LWW' : 'putConditional';
    const current: RunningProgress = {
      mode: label,
      sid: runSid,
      writers: n,
      rounds: r,
      done: 0,
      total: n * r,
    };
    active = current;
    try {
      await sync.put(runSid, '0');
      note({
        type: 'op',
        method: 'concurrency',
        status: 'START',
        summary: `${label} 开始：${n} 个并发写者 × ${r} 轮，sid=${runSid}，计数重置为 0`,
      });
      const startedAt = performance.now();
      let conflicts = 0;
      let callbackCalls = 0;

      const tasks: Promise<void>[] = [];
      for (let w = 0; w < n; w++) {
        tasks.push(
          (async () => {
            for (let i = 0; i < r; i++) {
              if (mode === 'blind') {
                // 经典 lost-update：网络读旧值 → +1 → 盲写。并发下互相覆盖。
                const old = await readCounterFor(runSid);
                await sync.put(runSid, String(old + 1));
              } else {
                await sync.putConditional(runSid, (old, attempts) => {
                  callbackCalls += 1;
                  if (attempts > 0) conflicts += 1;
                  return String(parseCounter(toBytes(old)) + 1);
                });
              }
              current.done += 1;
              active = { ...current };
            }
          })(),
        );
      }
      await Promise.all(tasks);
      const elapsedMs = Math.round(performance.now() - startedAt);
      const actual = await readCounterFor(runSid);
      const expected = n * r;
      const lost = expected - actual;
      history = [
        {
          id: nextRunId++,
          ts: Date.now(),
          mode: label,
          sid: runSid,
          writers: n,
          rounds: r,
          expected,
          actual,
          lost,
          conflicts,
          callbackCalls,
          elapsedMs,
        },
        ...history,
      ].slice(0, 50);
      note({
        type: 'op',
        method: 'concurrency',
        status: lost === 0 ? 'OK' : 'LOST',
        ok: lost === 0,
        summary:
          `${label} 完成：期望 ${expected}，实际 ${actual}，丢失 ${lost}，耗时 ${elapsedMs}ms` +
          (mode === 'conditional'
            ? `，merge 回调 ${callbackCalls} 次（其中 412 重跑 ${conflicts} 次）`
            : ''),
      });
    } catch (error) {
      note({
        type: 'error',
        method: 'concurrency',
        status: 'ERROR',
        ok: false,
        summary: describeError(error),
      });
    } finally {
      running = false;
      active = null;
    }
  }

  /** 网络读某 sid 的当前计数：merge 抛 ConvergedError = 只读不写（putConditional 内部是网络 GET）。 */
  async function readCounterFor(targetSid: string): Promise<number> {
    let current = 0;
    await client.sync!.putConditional(targetSid, (old) => {
      current = parseCounter(toBytes(old));
      throw new ConvergedError();
    });
    return current;
  }
</script>

<section class="rounded-[10px] border border-border bg-card text-card-foreground" aria-labelledby="conc-title">
  <div class="flex flex-col gap-3 p-4 sm:p-[18px]">
    <header class="flex flex-wrap items-baseline gap-2">
      <h2 class="text-[14px] font-semibold" id="conc-title">并发写实验</h2>
      <span class="font-mono text-[11.5px] text-muted-foreground">put vs putConditional</span>
    </header>
    <p class={hintClass}>
      每个写者循环「网络读计数 → +1 → 写回」：盲写走 put（LWW，并发覆盖即丢更新）；条件写走 putConditional（If-Match 前提，412 自动重读重跑 merge）。两种模式的读都绕缓存走网络，对比公平。
    </p>

    <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
      <label class="flex flex-col gap-1.5">
        <span class={fieldLabelClass}>Slot（sid）</span>
        <input class={monoInputClass} type="text" bind:value={sid} spellcheck="false" autocomplete="off" />
      </label>
      <label class="flex flex-col gap-1.5">
        <span class={fieldLabelClass}>并发写者</span>
        <input class={inputClass} type="number" bind:value={writers} min="1" max="50" />
      </label>
      <label class="flex flex-col gap-1.5">
        <span class={fieldLabelClass}>每人轮数</span>
        <input class={inputClass} type="number" bind:value={rounds} min="1" max="50" />
      </label>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Button variant="destructive" disabled={running || !client.sync} onclick={() => void experiment('blind')}>
        运行盲写 LWW 实验
      </Button>
      <Button variant="primary" disabled={running || !client.sync} onclick={() => void experiment('conditional')}>
        运行条件写并发实验
      </Button>
    </div>

    <!-- 进度区：只反映正在跑的那一次 -->
    <section class="rounded-[8px] border border-border bg-muted/40 px-3 py-2.5" aria-label="当前进度">
      <div class="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
        <h3 class="text-[12.5px] font-semibold">当前进度</h3>
        {#if active}
          <span class="font-mono text-[11.5px] text-muted-foreground">
            {active.mode}；sid {active.sid}；{active.writers} 写者 × {active.rounds} 轮
          </span>
        {/if}
      </div>
      {#if active}
        <div class="flex flex-col gap-1.5">
          <div class="flex items-baseline justify-between gap-2 text-[12px]">
            <span class="text-muted-foreground">{running ? '运行中（条件写冲突多时会慢，属正常）' : '收尾中…'}</span>
            <span class="font-mono">{active.done} / {active.total} 轮</span>
          </div>
          <div class="h-1.5 overflow-hidden rounded-full bg-border">
            <div
              class="h-full rounded-full bg-primary transition-[width]"
              style={`width: ${active.total ? Math.round((active.done / active.total) * 100) : 0}%`}
            ></div>
          </div>
        </div>
      {:else}
        <p class="text-[12px] text-muted-foreground">空闲：没有进行中的实验。点上面按钮开始，完成后结果记到下方历史。</p>
      {/if}
    </section>

    <!-- 历史区：每次完成的实验都留一行，最新在上 -->
    <section aria-label="实验历史">
      <div class="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
        <h3 class="text-[12.5px] font-semibold">实验历史</h3>
        <span class="text-[11.5px] text-muted-foreground">{history.length} 次</span>
      </div>
      {#if history.length === 0}
        <p class="rounded-[8px] border border-dashed border-border px-3 py-6 text-center text-[12px] text-muted-foreground">
          还没有完成的实验：跑一次后结果会留在历史里，重复跑会逐条累积。
        </p>
      {:else}
        <div class="scroll-thin overflow-x-auto rounded-[8px] border border-border">
          <table class="w-full text-left text-[12.5px]">
            <thead class="text-[11.5px] text-muted-foreground">
              <tr class="border-b border-border">
                <th class="px-2.5 py-1.5 font-medium">完成时刻</th>
                <th class="px-2.5 py-1.5 font-medium">模式</th>
                <th class="px-2.5 py-1.5 font-medium">sid</th>
                <th class="px-2.5 py-1.5 font-medium">写者 × 轮数</th>
                <th class="px-2.5 py-1.5 font-medium">期望</th>
                <th class="px-2.5 py-1.5 font-medium">实际</th>
                <th class="px-2.5 py-1.5 font-medium">丢失</th>
                <th class="px-2.5 py-1.5 font-medium">412 重跑</th>
                <th class="px-2.5 py-1.5 font-medium">耗时</th>
              </tr>
            </thead>
            <tbody>
              {#each history as run (run.id)}
                <tr class="border-b border-border last:border-b-0">
                  <td class="px-2.5 py-1.5 font-mono text-[11.5px] text-muted-foreground">{formatClock(run.ts)}</td>
                  <td class="px-2.5 py-1.5">{run.mode}</td>
                  <td class="px-2.5 py-1.5 font-mono text-[12px]">{run.sid}</td>
                  <td class="px-2.5 py-1.5 font-mono text-[12px]">{run.writers} × {run.rounds}</td>
                  <td class="px-2.5 py-1.5 font-mono text-[12px]">{run.expected}</td>
                  <td class="px-2.5 py-1.5 font-mono text-[12px]">{run.actual}</td>
                  <td class={`px-2.5 py-1.5 font-mono text-[12px] ${run.lost ? 'text-destructive' : 'text-success'}`}>{run.lost}</td>
                  <td class="px-2.5 py-1.5 font-mono text-[12px]">{run.mode === 'putConditional' ? run.conflicts : '—'}</td>
                  <td class="px-2.5 py-1.5 font-mono text-[12px]">{run.elapsedMs} ms</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <p class={hintClass}>
      条件写 412 后立即重读重跑 merge，不做退避也不封顶；RetryOptions 只管 429 / 网络错误的指数退避。高并发下总请求量随写者数平方增长，会触发用户级限流退避（429），表现为变慢而非卡死，规模取小一些更合适。
    </p>
  </div>
</section>
