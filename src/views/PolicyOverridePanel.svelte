<script lang="ts">
  import { DEFAULT_POLICY } from '@slot-sync/slotsyncjs';
  import {
    client,
    isValidMinAge,
    isValidRetentionWindow,
    isValidTop,
    type RetentionOverride,
  } from '../lib/client.svelte';

  const defaults = DEFAULT_POLICY.retention;

  // 表单为字符串形态：空 = 不覆盖该字段（用 SDK 默认值）。
  let windowText = $state(client.retentionOverride.window ?? '');
  let minAgeText = $state(
    client.retentionOverride.min_age !== undefined ? String(client.retentionOverride.min_age) : '',
  );
  let topText = $state(
    client.retentionOverride.top !== undefined ? String(client.retentionOverride.top) : '',
  );
  let rankText = $state(client.retentionOverride.rank ?? '');
  let expireText = $state(
    client.retentionOverride.expire_checkpoint !== undefined
      ? String(client.retentionOverride.expire_checkpoint)
      : '',
  );
  let rescanText = $state(
    client.retentionOverride.rescan_reclaimed !== undefined
      ? String(client.retentionOverride.rescan_reclaimed)
      : '',
  );

  let numberError = $state('');

  function commit(): void {
    const next: RetentionOverride = {};
    const errors: string[] = [];
    const w = windowText.trim();
    if (w) {
      if (isValidRetentionWindow(w)) next.window = w;
      else errors.push('window 需为正整数加单位 s/min/h/d/w/mon/y，如 "1w"');
    }
    const ma = minAgeText.trim();
    if (ma) {
      const n = Number(ma);
      if (isValidMinAge(n)) next.min_age = n;
      else errors.push('min_age 需为正整数');
    }
    const t = topText.trim();
    if (t) {
      const n = Number(t);
      if (isValidTop(n)) next.top = n;
      else errors.push('top 需为 1..2147483647 的整数');
    }
    if (rankText === 'age' || rankText === 'recency') next.rank = rankText;
    if (expireText === 'true' || expireText === 'false') {
      next.expire_checkpoint = expireText === 'true';
    }
    if (rescanText === 'true' || rescanText === 'false') {
      next.rescan_reclaimed = rescanText === 'true';
    }
    numberError = errors.join('；');
    client.retentionOverride = next;
  }

  const mergedRetention = $derived({ ...DEFAULT_POLICY.retention, ...client.retentionOverride });
  const overrideKeys = $derived(Object.keys(client.retentionOverride));
</script>

<section class="panel">
  <h2>应用侧策略（构造参数 policy: PolicyConfig；仅新建 cid 生效）</h2>
  <div class="row">
    <label style="flex: 1; min-width: 140px;">
      retention.window
      <input bind:value={windowText} oninput={commit} placeholder={defaults.window} />
    </label>
    <label style="flex: 1; min-width: 120px;">
      retention.min_age
      <input
        bind:value={minAgeText}
        oninput={commit}
        placeholder={String(defaults.min_age)}
        inputmode="numeric"
      />
    </label>
    <label style="flex: 1; min-width: 120px;">
      retention.top
      <input bind:value={topText} oninput={commit} placeholder={String(defaults.top)} inputmode="numeric" />
    </label>
    <label style="flex: 1; min-width: 130px;">
      retention.rank
      <select bind:value={rankText} onchange={commit}>
        <option value="">（默认 {defaults.rank}）</option>
        <option value="age">age</option>
        <option value="recency">recency</option>
      </select>
    </label>
    <label style="flex: 1; min-width: 150px;">
      retention.expire_checkpoint
      <select bind:value={expireText} onchange={commit}>
        <option value="">（默认 {String(defaults.expire_checkpoint)}）</option>
        <option value="true">true</option>
        <option value="false">false</option>
      </select>
    </label>
    <label style="flex: 1; min-width: 150px;">
      retention.rescan_reclaimed
      <select bind:value={rescanText} onchange={commit}>
        <option value="">（默认 {String(defaults.rescan_reclaimed)}）</option>
        <option value="true">true</option>
        <option value="false">false</option>
      </select>
    </label>
  </div>
  {#if numberError}
    <p style="color: var(--err); margin: 6px 0 0;">{numberError}（非法字段未计入 override）</p>
  {/if}
  <p class="muted" style="margin: 8px 0 0;">
    留空 = 不覆盖，SDK 用 DEFAULT_POLICY 默认值。override 是 createSlotSync
    的构造参数：已登录时变更 override，点「登录 / 授权」会先登出清除旧凭据，再以新 policy
    重建实例并重新走 authorize；override 与默认值合并后随 authorize 扩展参数发给网关，由用户在
    WebUI 确认页确认。网关只把这次传的 policy 用作<strong>新建 cid 的初始策略</strong>；已登记的
    cid 沿用已保存的策略（要改请到网关账户设置里改），此时 policy.get() 可能与下方预览不同。
    要演示覆盖，请使用一个尚未创建过的 cid。
  </p>
  <div class="row" style="align-items: flex-start; margin-top: 8px;">
    <div style="flex: 1; min-width: 240px;">
      <p class="muted" style="margin: 0 0 4px;">
        应用 override（发给 SDK 的 PolicyConfig.retention）：{overrideKeys.length === 0
          ? '（空，全部用默认值）'
          : `${overrideKeys.length} 个字段`}
      </p>
      <pre style="margin: 0;">{JSON.stringify(client.retentionOverride, null, 2)}</pre>
    </div>
    <div style="flex: 1; min-width: 240px;">
      <p class="muted" style="margin: 0 0 4px;">
        与 DEFAULT_POLICY 浅合并后的完整 retention（请求的新建 cid 初始策略预览）：
      </p>
      <pre style="margin: 0;">{JSON.stringify(mergedRetention, null, 2)}</pre>
    </div>
  </div>
  {#if client.sync && client.policyOverrideChanged()}
    <p style="color: var(--err); margin: 8px 0 0;">
      当前实例构造后 override 已变更 — 重新点「登录 / 授权」会先退出当前登录，再以新 policy
      重建实例并重新授权（仅对新建 cid 生效）。
    </p>
  {/if}
</section>
