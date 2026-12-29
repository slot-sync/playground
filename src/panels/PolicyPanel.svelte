<script lang="ts">
  import { ExternalLink } from '@lucide/svelte';
  import { policyEditUrl, type Policy, type SlotSync } from '@slot-sync/slotsyncjs';
  import Button from '../lib/components/Button.svelte';
  import CodeBlock from '../lib/components/CodeBlock.svelte';
  import CopyButton from '../lib/components/CopyButton.svelte';
  import { apiPolicyGet } from '../lib/api';
  import { client } from '../lib/client.svelte';
  import { describeError, note } from '../lib/log.svelte';
  import { canonicalPolicy, parseRetentionDraft } from '../lib/policy';
  import { fieldLabelClass, hintClass, inputClass, selectClass } from '../lib/styles';

  /* ---------- WebUI 预填流（已有 cid） ---------- */
  let windowText = $state('');
  let minAgeText = $state('');
  let topText = $state('');
  let rankText = $state('age');
  let expireText = $state('true');
  let rescanText = $state('true');

  /** 最近一次从网关读取到的完整策略（固定字段顺序的 JSON）；空串 = 尚未加载。 */
  let loadedJson = $state('');
  let loadError = $state('');
  let loading = $state(false);
  let loadedSync: SlotSync | null = null;
  let requestSeq = 0;

  const draft = $derived({
    window: windowText,
    min_age: minAgeText,
    top: topText,
    rank: rankText,
    expire_checkpoint: expireText,
    rescan_reclaimed: rescanText,
  });
  const parsed = $derived(parseRetentionDraft(draft));
  const errors = $derived(loadedJson ? parsed.errors : []);
  const dirty = $derived(
    loadedJson !== '' && parsed.policy !== null && JSON.stringify(parsed.policy) !== loadedJson,
  );

  function applyPolicy(policy: Policy): void {
    const normalized = canonicalPolicy(policy);
    windowText = normalized.retention.window;
    minAgeText = String(normalized.retention.min_age);
    topText = String(normalized.retention.top);
    rankText = normalized.retention.rank;
    expireText = String(normalized.retention.expire_checkpoint);
    rescanText = String(normalized.retention.rescan_reclaimed);
    loadedJson = JSON.stringify(normalized);
  }

  async function loadCurrent(): Promise<void> {
    const sync = client.sync;
    if (!sync) return;
    const seq = ++requestSeq;
    loading = true;
    loadError = '';
    try {
      const policy = await apiPolicyGet(sync);
      if (seq !== requestSeq) return;
      applyPolicy(policy);
    } catch (error) {
      if (seq !== requestSeq) return;
      loadError = describeError(error);
    } finally {
      if (seq === requestSeq) loading = false;
    }
  }

  // 登录成功或 SDK 实例更换后，先读取当前生效策略并预填；登出/过期时丢弃草稿。
  $effect(() => {
    const status = client.status;
    const sync = client.sync;
    if (status !== 'authenticated' || !sync) {
      loadedSync = null;
      requestSeq += 1;
      loading = false;
      loadedJson = '';
      loadError = '';
      return;
    }
    if (loadedSync === sync) return;
    loadedSync = sync;
    loadedJson = '';
    loadError = '';
    void loadCurrent();
  });

  // 预填链接用真正的 <a href> 打开：不用 window.open —— Safari 会把点击处理器里的
  // window.open 当弹窗拦截（录制复现：日志有 OP，但新标签页不出现）。
  const editUrl = $derived.by(() => {
    if (!dirty || !parsed.policy) return null;
    try {
      // 无状态纯函数（SDK 顶层导出）：显式传 gatewayUrl/cid/policy，不需要实例。
      return policyEditUrl({
        gatewayUrl: new URL(client.gatewayUrl, window.location.origin).toString(),
        cid: client.cid,
        policy: parsed.policy,
      });
    } catch {
      return null;
    }
  });

  function logOpenWebUi(): void {
    if (!editUrl) return;
    note({
      type: 'op',
      method: 'policyEditUrl',
      status: 'OK',
      summary: `打开 WebUI 策略覆盖页（cid=${client.cid}，预填参数由 SDK policyEditUrl() 生成）`,
    });
  }

  /* ---------- 当前生效策略（只读） ---------- */
  let rawPolicy = $state('');
  let rawLoading = $state(false);

  async function fetchPolicy(): Promise<void> {
    const sync = client.sync;
    if (!sync) return;
    rawLoading = true;
    try {
      const policy = await apiPolicyGet(sync);
      rawPolicy = JSON.stringify(policy, null, 2);
    } catch {
      // 已进日志
    } finally {
      rawLoading = false;
    }
  }
</script>

<div class="flex flex-col gap-4">
  <section class="rounded-[10px] border border-border bg-card text-card-foreground" aria-labelledby="policy-edit-title">
    <div class="flex flex-col gap-3 p-4 sm:p-[18px]">
      <header class="flex flex-wrap items-baseline gap-2">
        <h2 class="text-[14px] font-semibold" id="policy-edit-title">策略编辑 · WebUI 预填</h2>
        <span class="font-mono text-[11.5px] text-muted-foreground">policy.get() + policyEditUrl()</span>
      </header>
      <p class={hintClass}>
        登录后自动读取 <code class="font-mono">policy.get()</code> 并预填；本页只改草稿，打开 WebUI 核对并保存后才写入网关。
      </p>

      <div class="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onclick={() => void loadCurrent()} disabled={loading || !client.sync}>
          {loading ? '读取中…' : '重新读取当前策略'}
        </Button>
        <span class="text-[12px] text-muted-foreground">
          {#if loading}
            读取中…
          {:else if loadedJson}
            已预填 cid <span class="font-mono">{client.cid}</span> 的当前策略；重新读取会丢弃草稿
          {:else}
            尚未读取
          {/if}
        </span>
      </div>

      {#if loadError}
        <p class="text-[12px] text-destructive">读取当前策略失败：{loadError}</p>
      {/if}

      {#if loadedJson}
        <div class="grid gap-2.5 sm:grid-cols-3">
          <label class="flex flex-col gap-1.5">
            <span class={fieldLabelClass}>retention.window</span>
            <input class={inputClass} bind:value={windowText} />
          </label>
          <label class="flex flex-col gap-1.5">
            <span class={fieldLabelClass}>retention.min_age</span>
            <input class={inputClass} bind:value={minAgeText} inputmode="numeric" />
          </label>
          <label class="flex flex-col gap-1.5">
            <span class={fieldLabelClass}>retention.top</span>
            <input class={inputClass} bind:value={topText} inputmode="numeric" />
          </label>
          <label class="flex flex-col gap-1.5">
            <span class={fieldLabelClass}>retention.rank</span>
            <select class={selectClass} bind:value={rankText} aria-label="retention.rank">
              <option value="age">age</option>
              <option value="recency">recency</option>
            </select>
          </label>
          <label class="flex flex-col gap-1.5">
            <span class={fieldLabelClass}>retention.expire_checkpoint</span>
            <select class={selectClass} bind:value={expireText} aria-label="retention.expire_checkpoint">
              <option value="true">true</option>
              <option value="false">false</option>
            </select>
          </label>
          <label class="flex flex-col gap-1.5">
            <span class={fieldLabelClass}>retention.rescan_reclaimed</span>
            <select class={selectClass} bind:value={rescanText} aria-label="retention.rescan_reclaimed">
              <option value="true">true</option>
              <option value="false">false</option>
            </select>
          </label>
        </div>

        {#if errors.length > 0}
          <p class="text-[12px] text-destructive">{errors.join('；')}</p>
        {/if}

        <div class="overflow-hidden rounded-[8px] border border-code-border bg-code-bg">
          <div class="flex items-center justify-between gap-2 border-b border-code-border px-3 py-1.5">
            <span class="text-[11.5px] font-medium text-muted-foreground">WebUI 预填策略</span>
            {#if parsed.policy}
              <CopyButton text={JSON.stringify(parsed.policy, null, 2)} label="复制" />
            {/if}
          </div>
          {#if parsed.policy}
            <CodeBlock code={JSON.stringify(parsed.policy, null, 2)} lang="json" />
          {:else}
            <p class="px-3 py-2.5 text-[12px] text-muted-foreground">（修正字段后生成）</p>
          {/if}
        </div>

        <div class="flex flex-wrap items-center gap-2">
          {#if editUrl}
            <Button variant="primary" href={editUrl} target="_blank" rel="noopener noreferrer" onclick={logOpenWebUi}>
              打开 WebUI 策略覆盖页面
              <ExternalLink class="size-[13px]" aria-hidden="true" />
            </Button>
          {:else}
            <Button variant="primary" disabled>打开 WebUI 策略覆盖页面</Button>
          {/if}
          <span class="text-[12px] text-muted-foreground">
            {#if errors.length > 0}
              修正字段后可生成预填链接。
            {:else if !dirty}
              未修改。
            {:else}
              已修改；在 WebUI 核对并保存后生效。
            {/if}
          </span>
        </div>
      {/if}
    </div>
  </section>

  <section class="rounded-[10px] border border-border bg-card text-card-foreground" aria-labelledby="policy-read-title">
    <div class="flex flex-col gap-3 p-4 sm:p-[18px]">
      <header class="flex flex-wrap items-baseline gap-2">
        <h2 class="text-[14px] font-semibold" id="policy-read-title">当前生效策略</h2>
        <span class="font-mono text-[11.5px] text-muted-foreground">sync.policy.get()</span>
      </header>
      <div class="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" disabled={rawLoading || !client.sync} onclick={() => void fetchPolicy()}>
          {rawLoading ? '读取中…' : 'policy.get() 刷新'}
        </Button>
        <span class="text-[12px] text-muted-foreground">网关当前生效值，只读</span>
      </div>
      {#if rawPolicy}
        <div class="overflow-hidden rounded-[8px] border border-code-border bg-code-bg">
          <CodeBlock code={rawPolicy} lang="json" />
        </div>
      {/if}
    </div>
  </section>
</div>
