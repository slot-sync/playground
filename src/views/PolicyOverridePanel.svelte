<script lang="ts">
  import type { Policy, SlotSync } from '@slot-sync/slotsyncjs';
  import { client } from '../lib/client.svelte';
  import { describeError, log } from '../lib/log';
  import {
    buildPolicyEditUrl,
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
  const editUrl = $derived.by(() => {
    if (!dirty || !parsed.policy) return null;
    try {
      return buildPolicyEditUrl(client.gatewayUrl, client.cid, parsed.policy);
    } catch {
      return null;
    }
  });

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
    log('op', `policy.get() — 读取当前策略用于预填（cid=${client.cid}）`);
    try {
      const policy = await sync.policy.get();
      if (seq !== requestSeq) return;
      applyPolicy(policy);
      log('ok', 'policy.get() 完成，已预填当前策略');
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

  function openWebUi(): void {
    if (!editUrl) return;
    log('op', `打开 WebUI 策略覆盖页面（cid=${client.cid}，携带修改后的策略预填参数）`);
    window.open(editUrl, '_blank', 'noopener,noreferrer');
  }
</script>

<section class="panel">
  <h2>策略编辑 · WebUI 预填流（修改当前 cid 的生效策略）</h2>
  <p class="muted" style="margin: 0 0 8px;">
    与「合并流」（登录前声明 override、仅新建 cid 生效）不同，本面板用于<strong>修改已登记 cid
    的生效策略</strong>：登录后自动调用 <code>policy.get()</code> 读取当前 cid 的生效策略并预填下方字段。
    修改只发生在本页草稿；确认无误后点「打开 WebUI 策略覆盖页面」，修改后的完整策略会随 URL
    预填到网关 WebUI 的策略编辑表单，仍需在 WebUI 中核对并保存才会生效（策略写入仅限用户）。
    （预填 URL 格式同 slotsync#31；需要网关 WebUI 已支持策略预填。）
  </p>
  <div class="row">
    <button class="secondary" onclick={() => void loadCurrent()} disabled={loading}>
      {loading ? '读取中…' : '重新读取当前策略'}
    </button>
    <span class="muted">
      {#if loading}
        正在读取 cid={client.cid} 的当前策略…
      {:else if loadedJson}
        已预填 cid={client.cid} 的当前策略（重新读取会丢弃下方尚未提交的修改）
      {:else}
        尚未读取到当前策略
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
        {errors.join('；')}（修正前不会生成 WebUI 预填链接）
      </p>
    {/if}
    <div style="margin-top: 10px;">
      <p class="muted" style="margin: 0 0 4px;">
        修改后的完整策略 JSON（WebUI 预填内容的原文；仅 v1 完整 Policy 可生成链接）：
      </p>
      <pre style="margin: 0;">{parsed.policy
          ? JSON.stringify(parsed.policy, null, 2)
          : '（当前表单存在非法字段，修正后才能组装完整策略）'}</pre>
    </div>
    <div class="row" style="align-items: center; margin-top: 10px;">
      <button onclick={openWebUi} disabled={!editUrl}>打开 WebUI 策略覆盖页面 ↗</button>
      <span class="muted">
        {#if errors.length > 0}
          请先修正上方字段错误。
        {:else if !dirty}
          当前与读取到的生效策略一致；修改任一字段后即可一键打开 WebUI 策略覆盖页面。
        {:else}
          已修改；打开后在 WebUI 核对并点击保存才会写入网关。
        {/if}
      </span>
    </div>
  {/if}
</section>
