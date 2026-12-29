<script lang="ts">
  import Button from '../lib/components/Button.svelte';
  import JsonEditor from '../lib/components/JsonEditor.svelte';
  import { apiDelete, apiDeleteConditional, apiPut, apiPutConditional } from '../lib/api';
  import { client } from '../lib/client.svelte';
  import { fieldLabelClass, hintClass, inputClass } from '../lib/styles';
  import { workbench } from '../lib/workbench.svelte';

  const jsonValid = $derived.by(() => {
    try {
      JSON.parse(workbench.draft);
      return true;
    } catch {
      return false;
    }
  });

  async function put(): Promise<void> {
    const sync = client.sync;
    if (!sync || workbench.busy) return;
    workbench.busy = true;
    try {
      await apiPut(sync, workbench.sid, workbench.draft);
    } catch {
      // 已进日志
    } finally {
      workbench.busy = false;
    }
  }

  async function putConditional(): Promise<void> {
    const sync = client.sync;
    if (!sync || workbench.busy) return;
    workbench.busy = true;
    try {
      // merge 回调固定返回文本框内容：冲突后重跑仍是同一目标值，412 次数见日志摘要。
      await apiPutConditional(
        sync,
        workbench.sid,
        () => workbench.draft,
        workbench.draft,
        workbench.maxRetries,
      );
    } catch {
      // 已进日志
    } finally {
      workbench.busy = false;
    }
  }

  async function remove(): Promise<void> {
    const sync = client.sync;
    if (!sync || workbench.busy) return;
    workbench.busy = true;
    try {
      await apiDelete(sync, workbench.sid);
    } catch {
      // 已进日志
    } finally {
      workbench.busy = false;
    }
  }

  async function removeConditional(): Promise<void> {
    const sync = client.sync;
    if (!sync || workbench.busy) return;
    workbench.busy = true;
    try {
      await apiDeleteConditional(sync, workbench.sid, workbench.maxRetries);
    } catch {
      // 已进日志
    } finally {
      workbench.busy = false;
    }
  }
</script>

<section class="rounded-[10px] border border-border bg-card text-card-foreground" aria-labelledby="write-title">
  <div class="flex flex-col gap-3 p-4 sm:p-[18px]">
    <header class="flex flex-wrap items-start justify-between gap-2">
      <div class="flex items-baseline gap-2">
        <h2 class="text-[14px] font-semibold" id="write-title">写入</h2>
        <span class="font-mono text-[11.5px] text-muted-foreground">sync.put(sid, value)</span>
      </div>
    </header>

    <div class="flex flex-col gap-1.5">
      <div class="flex items-center justify-between gap-2">
        <span class={fieldLabelClass}>写入内容</span>
        <span class={jsonValid ? 'text-[11.5px] text-success' : 'text-[11.5px] text-muted-foreground'}>
          {jsonValid ? 'JSON 合法' : '按原样文本写入'}
        </span>
      </div>
      <JsonEditor bind:value={workbench.draft} ariaLabel="写入内容" minHeight="148px" />
    </div>

    <div class="flex flex-col gap-1.5 sm:max-w-[300px]">
      <label class={fieldLabelClass} for="retry-limit">条件写重试上限（429 / 网络错误）</label>
      <input
        id="retry-limit"
        class={inputClass}
        type="number"
        min="0"
        step="1"
        bind:value={workbench.maxRetries}
        placeholder="留空 = SDK 默认 3"
      />
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Button variant="primary" disabled={workbench.busy || !client.sync} onclick={() => void put()}>
        写入 put
      </Button>
      <Button variant="secondary" disabled={workbench.busy || !client.sync} onclick={() => void putConditional()}>
        条件写 putConditional
      </Button>
      <Button variant="destructive" disabled={workbench.busy || !client.sync} onclick={() => void remove()}>
        删除 delete
      </Button>
      <Button variant="destructive-ghost" disabled={workbench.busy || !client.sync} onclick={() => void removeConditional()}>
        条件删除 deleteConditional
      </Button>
    </div>
    <p class={hintClass}>
      条件写走乐观合并：merge 回调固定返回文本框内容，412 版本冲突时 SDK 重读并重跑回调（次数见日志）；条件删除的 predicate 固定返回 true。
    </p>
  </div>
</section>
