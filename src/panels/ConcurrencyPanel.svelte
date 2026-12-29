<script lang="ts">
  import { ConvergedError } from '@slot-sync/slotsyncjs';
  import Button from '../lib/components/Button.svelte';
  import { client } from '../lib/client.svelte';
  import { describeError, note } from '../lib/log.svelte';
  import { fieldLabelClass, hintClass, inputClass, monoInputClass } from '../lib/styles';

  let sid = $state('counter');
  let writers = $state(5);
  let rounds = $state(3);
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

  const totalRounds = $derived(Math.max(1, Math.min(50, writers)) * Math.max(1, Math.min(50, rounds)));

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
      note({
        type: 'op',
        method: 'concurrency',
        status: 'START',
        summary: `${label} 开始：${n} 个并发写者 × ${r} 轮，sid=${sid}，计数重置为 0`,
      });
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
                await sync.putConditional(sid, (old, attempts) => {
                  callbackCalls += 1;
                  if (attempts > 0) conflicts += 1;
                  return String(parseCounter(toBytes(old)) + 1);
                });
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
      note({
        type: 'op',
        method: 'concurrency',
        status: expected - actual === 0 ? 'OK' : 'LOST',
        ok: expected - actual === 0,
        summary:
          `${label} 完成：期望 ${expected}，实际 ${actual}，丢失 ${expected - actual}，耗时 ${elapsedMs}ms` +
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
    }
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

    {#if running}
      <div class="flex flex-col gap-1.5">
        <p class="text-[12px] text-muted-foreground">实验进行中：{progress} / {totalRounds} 轮完成（条件写冲突多时会慢，属正常）</p>
        <div class="h-1.5 overflow-hidden rounded-full bg-muted">
          <div class="h-full rounded-full bg-primary transition-[width]" style={`width: ${totalRounds ? Math.round((progress / totalRounds) * 100) : 0}%`}></div>
        </div>
      </div>
    {/if}

    {#if result}
      <div class="overflow-x-auto rounded-[8px] border border-border">
        <table class="w-full text-left text-[12.5px]">
          <thead class="text-[11.5px] text-muted-foreground">
            <tr class="border-b border-border">
              <th class="px-2.5 py-1.5 font-medium">模式</th>
              <th class="px-2.5 py-1.5 font-medium">期望计数</th>
              <th class="px-2.5 py-1.5 font-medium">实际计数</th>
              <th class="px-2.5 py-1.5 font-medium">丢失更新</th>
              <th class="px-2.5 py-1.5 font-medium">412 重跑</th>
              <th class="px-2.5 py-1.5 font-medium">耗时</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="px-2.5 py-1.5">{result.mode}</td>
              <td class="px-2.5 py-1.5 font-mono text-[12px]">{result.expected}</td>
              <td class="px-2.5 py-1.5 font-mono text-[12px]">{result.actual}</td>
              <td class={`px-2.5 py-1.5 font-mono text-[12px] ${result.lost ? 'text-destructive' : 'text-success'}`}>{result.lost}</td>
              <td class="px-2.5 py-1.5 font-mono text-[12px]">{result.mode === 'putConditional' ? result.conflicts : '—'}</td>
              <td class="px-2.5 py-1.5 font-mono text-[12px]">{result.elapsedMs} ms</td>
            </tr>
          </tbody>
        </table>
      </div>
    {/if}

    <p class={hintClass}>
      条件写 412 后立即重读重跑 merge，不做退避也不封顶；RetryOptions 只管 429 / 网络错误的指数退避。高并发下总请求量随写者数平方增长，会触发用户级限流退避（429），表现为变慢而非卡死，规模取小一些更合适。
    </p>
  </div>
</section>
