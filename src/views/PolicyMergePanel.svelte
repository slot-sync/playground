<script lang="ts">
  import { DEFAULT_POLICY } from '@slot-sync/slotsyncjs';
  import { client } from '../lib/client.svelte';
  import {
    isValidMinAge,
    isValidRetentionWindow,
    isValidTop,
    type RetentionOverride,
  } from '../lib/policy';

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
      else errors.push('min_age 需为正整数（微秒）');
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
  <h2>策略覆盖 · 合并流（构造参数 policy: PolicyConfig → authorize 扩展参数）</h2>
  <p class="muted" style="margin: 0 0 8px;">
    应用声明 retention 覆盖（留空 = 不覆盖，用 SDK DEFAULT_POLICY 默认值），SDK
    将覆盖与默认值<strong>浅合并</strong>为完整策略，在登录时随 authorize 扩展参数发给网关，由用户在
    WebUI 确认页确认或修改。网关只把这次提交的策略用作<strong>新建 cid 的初始策略</strong>；已登记的
    cid 沿用已保存的策略（修改请走下方「策略编辑 · WebUI 预填流」面板）。要演示合并流，请使用一个尚未创建过的
    cid。
  </p>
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
      <input
        bind:value={topText}
        oninput={commit}
        placeholder={String(defaults.top)}
        inputmode="numeric"
      />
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
        与 DEFAULT_POLICY 浅合并后的完整 retention（随 authorize 提交的初始策略预览）：
      </p>
      <pre style="margin: 0;">{JSON.stringify(mergedRetention, null, 2)}</pre>
    </div>
  </div>
  {#if client.sync && client.policyOverrideChanged()}
    <p style="color: var(--err); margin: 8px 0 0;">
      当前实例构造后 override 已变更 — 重新点「登录 / 授权」会先退出当前登录，再以新 policy
      重建实例并重新走 authorize（仅对新建 cid 生效）。
    </p>
  {/if}
</section>
