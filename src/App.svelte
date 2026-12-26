<script lang="ts">
  import ConnectionPanel from './views/ConnectionPanel.svelte';
  import SlotsPanel from './views/SlotsPanel.svelte';
  import ValuePanel from './views/ValuePanel.svelte';
  import SubscribePanel from './views/SubscribePanel.svelte';
  import ConcurrencyPanel from './views/ConcurrencyPanel.svelte';
  import PolicyPanel from './views/PolicyPanel.svelte';
  import PolicyOverridePanel from './views/PolicyOverridePanel.svelte';
  import PolicyMergePanel from './views/PolicyMergePanel.svelte';
  import LogPanel from './views/LogPanel.svelte';
  import { client } from './lib/client.svelte';

  // 页面加载即按持久化配置构造实例：OAuth 回跳（?code&state）由 SDK 构造时消费。
  client.connect();
</script>

<main>
  <header class="row" style="justify-content: space-between;">
    <h1>SlotSync Playground</h1>
    <span class="muted">独立静态站点 · 只经 slotsyncjs SDK 打网关 · build <code>{__COMMIT_SHA__}</code></span>
  </header>

  <ConnectionPanel />
  <PolicyMergePanel />
  {#if client.status === 'authenticated'}
    <PolicyOverridePanel />
    <SlotsPanel />
    <ValuePanel />
    <SubscribePanel />
    <ConcurrencyPanel />
    <PolicyPanel />
  {:else}
    <section class="panel">
      <p class="muted">登录并授权后，这里会出现 slot 列表、读写、条件写、订阅与策略等面板。</p>
    </section>
  {/if}
  <LogPanel />
</main>
