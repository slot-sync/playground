<script lang="ts">
  import { policyEditUrl, type Policy, type SlotSync } from '@slot-sync/slotsyncjs';
  import { client } from '../lib/client.svelte';
  import { describeError, log } from '../lib/log';
  import {
    canonicalPolicy,
    parseRetentionDraft,
  } from '../lib/policy';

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
    loadedJson !== '' &&
      parsed.policy !== null &&
      JSON.stringify(parsed.policy) !== loadedJson,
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
    log('op', `policy.get() 预填（cid=${client.cid}）`);
    try {
      const policy = await sync.policy.get();
      if (seq !== requestSeq) return;
      applyPolicy(policy);
      log('ok', 'policy.get() 完成，已预填');
    } catch (error) {
      if (seq !== requestSeq) return;
      loadError = describeError(error);
      log('err', `policy.get: ${loadError}`);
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
      // 无状态纯函数（SDK 顶层导出）：显式传 gatewayUrl/cid/policy，不需要实例；
      // gatewayUrl 先按页面 origin 解析成绝对地址（与 SDK 构造实例时的解析口径一致）。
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
    log('op', `打开 WebUI 策略覆盖页（cid=${client.cid}，预填参数由 SDK policyEditUrl() 生成）`);
  }
</script>

<section class="panel">
  <h2>策略编辑 · WebUI 预填流（已有 cid）</h2>
  <p class="muted" style="margin: 0 0 8px;">
    登录后自动读取 <code>policy.get()</code> 并预填；本页只改草稿，打开 WebUI 核对并保存后才写入。
  </p>
  <div class="row">
    <button class="secondary" onclick={() => void loadCurrent()} disabled={loading}>
      {loading ? '读取中…' : '重新读取当前策略'}
    </button>
    <span class="muted">
      {#if loading}
        读取中…
      {:else if loadedJson}
        已预填 cid={client.cid} 的当前策略；重新读取会丢弃草稿
      {:else}
        尚未读取
      {/if}
    </span>
  </div>
  {#if loadError}
    <p style="color: var(--err); margin: 8px 0 0;">读取当前策略失败：{loadError}</p>
  {/if}

  {#if loadedJson}
    <div class="row" style="align-items: flex-start; margin-top: 10px;">
      <label style="flex: 1; min-width: 160px;">
        retention.window
        <input bind:value={windowText} />
      </label>
      <label style="flex: 1; min-width: 140px;">
        retention.min_age
        <input bind:value={minAgeText} inputmode="numeric" />
      </label>
      <label style="flex: 1; min-width: 130px;">
        retention.top
        <input bind:value={topText} inputmode="numeric" />
      </label>
      <label style="flex: 1; min-width: 130px;">
        retention.rank
        <select bind:value={rankText}>
          <option value="age">age</option>
          <option value="recency">recency</option>
        </select>
      </label>
      <label style="flex: 1; min-width: 150px;">
        retention.expire_checkpoint
        <select bind:value={expireText}>
          <option value="true">true</option>
          <option value="false">false</option>
        </select>
      </label>
      <label style="flex: 1; min-width: 160px;">
        retention.rescan_reclaimed
        <select bind:value={rescanText}>
          <option value="true">true</option>
          <option value="false">false</option>
        </select>
      </label>
    </div>
    {#if errors.length > 0}
      <p style="color: var(--err); margin: 6px 0 0;">
        {errors.join('；')}
      </p>
    {/if}
    <div style="margin-top: 10px;">
      <p class="muted" style="margin: 0 0 4px;">
        WebUI 预填策略（JSON）：
      </p>
      <pre style="margin: 0;">{parsed.policy
          ? JSON.stringify(parsed.policy, null, 2)
          : '（修正字段后生成）'}</pre>
    </div>
    <div class="row" style="align-items: center; margin-top: 10px;">
      {#if editUrl}
        <a
          class="button-link"
          href={editUrl}
          target="_blank"
          rel="noopener noreferrer"
          onclick={logOpenWebUi}
        >
          打开 WebUI 策略覆盖页面 ↗
        </a>
      {:else}
        <button disabled>打开 WebUI 策略覆盖页面 ↗</button>
      {/if}
      <span class="muted">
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
</section>
