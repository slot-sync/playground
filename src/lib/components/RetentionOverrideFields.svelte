<script lang="ts">
  import { DEFAULT_POLICY } from '@slot-sync/slotsyncjs';
  import { client } from '../client.svelte';
  import {
    isValidMinAge,
    isValidRetentionWindow,
    isValidTop,
    type RetentionOverride,
  } from '../policy';
  import { fieldLabelClass, monoInputClass, selectClass } from '../styles';
  import Badge from './Badge.svelte';

  const defaults = DEFAULT_POLICY.retention;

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
  let error = $state('');

  /** 每个字段留空 = 不覆盖；非法值不进 override 并在下方提示。 */
  function commit(): void {
    const next: RetentionOverride = {};
    const errors: string[] = [];
    const window = windowText.trim();
    if (window) {
      if (isValidRetentionWindow(window)) next.window = window;
      else errors.push('window 需为正整数加单位 s/min/h/d/w/mon/y，如 1w');
    }
    const minAge = minAgeText.trim();
    if (minAge) {
      const value = Number(minAge);
      if (isValidMinAge(value)) next.min_age = value;
      else errors.push('min_age 需为正整数（微秒）');
    }
    const top = topText.trim();
    if (top) {
      const value = Number(top);
      if (isValidTop(value)) next.top = value;
      else errors.push('top 需为 1..2147483647 的整数');
    }
    if (rankText === 'age' || rankText === 'recency') next.rank = rankText;
    if (expireText === 'true' || expireText === 'false') {
      next.expire_checkpoint = expireText === 'true';
    }
    if (rescanText === 'true' || rescanText === 'false') {
      next.rescan_reclaimed = rescanText === 'true';
    }
    error = errors.length > 0 ? `${errors.join('；')}（非法字段未计入覆盖）` : '';
    client.retentionOverride = next;
  }

  const merged = $derived({ ...DEFAULT_POLICY.retention, ...client.retentionOverride });
  const overrideCount = $derived(Object.keys(client.retentionOverride).length);
</script>

<div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
  <label class="flex flex-col gap-1">
    <span class={fieldLabelClass}>retention.window</span>
    <input class={monoInputClass} bind:value={windowText} oninput={commit} placeholder={defaults.window} spellcheck="false" autocomplete="off" />
  </label>
  <label class="flex flex-col gap-1">
    <span class={fieldLabelClass}>retention.min_age</span>
    <input class={monoInputClass} bind:value={minAgeText} oninput={commit} placeholder={String(defaults.min_age)} inputmode="numeric" autocomplete="off" />
  </label>
  <label class="flex flex-col gap-1">
    <span class={fieldLabelClass}>retention.top</span>
    <input class={monoInputClass} bind:value={topText} oninput={commit} placeholder={String(defaults.top)} inputmode="numeric" autocomplete="off" />
  </label>
  <label class="flex flex-col gap-1">
    <span class={fieldLabelClass}>retention.rank</span>
    <select class={selectClass} bind:value={rankText} onchange={commit} aria-label="retention.rank">
      <option value="">默认 {defaults.rank}</option>
      <option value="age">age</option>
      <option value="recency">recency</option>
    </select>
  </label>
  <label class="flex flex-col gap-1">
    <span class={fieldLabelClass}>retention.expire_checkpoint</span>
    <select class={selectClass} bind:value={expireText} onchange={commit} aria-label="retention.expire_checkpoint">
      <option value="">默认 {String(defaults.expire_checkpoint)}</option>
      <option value="true">true</option>
      <option value="false">false</option>
    </select>
  </label>
  <label class="flex flex-col gap-1">
    <span class={fieldLabelClass}>retention.rescan_reclaimed</span>
    <select class={selectClass} bind:value={rescanText} onchange={commit} aria-label="retention.rescan_reclaimed">
      <option value="">默认 {String(defaults.rescan_reclaimed)}</option>
      <option value="true">true</option>
      <option value="false">false</option>
    </select>
  </label>
</div>

{#if error}
  <p class="mt-2 text-[12px] text-destructive">{error}</p>
{/if}

<div class="mt-2.5 flex flex-wrap items-center gap-2">
  <Badge tone={overrideCount > 0 ? 'primary' : 'neutral'}>
    {overrideCount > 0 ? `覆盖 ${overrideCount} 个字段` : '不覆盖，全部用 SDK 默认值'}
  </Badge>
  <span class="text-[12px] text-muted-foreground">
    {client.sync && client.policyOverrideChanged() ? '已变更：下次登录会以新 policy 重建实例' : '随 authorize 提交，只在新建 cid 的确认页生效'}
  </span>
</div>

<details class="mt-2 text-[12px]">
  <summary class="cursor-pointer text-muted-foreground select-none">查看与默认值合并后的 retention</summary>
  <pre class="mt-1.5 overflow-x-auto rounded-[6px] border border-code-border bg-code-bg p-2.5 font-mono text-[11.5px] leading-[1.55]">{JSON.stringify(merged, null, 2)}</pre>
</details>
