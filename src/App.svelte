<script lang="ts">
  import ConnectionPanel from './views/ConnectionPanel.svelte';
  import SlotsPanel from './views/SlotsPanel.svelte';
  import ValuePanel from './views/ValuePanel.svelte';
  import SubscribePanel from './views/SubscribePanel.svelte';
  import ConcurrencyPanel from './views/ConcurrencyPanel.svelte';
  import CachePanel from './views/CachePanel.svelte';
  import PolicyPanel from './views/PolicyPanel.svelte';
  import PolicyOverridePanel from './views/PolicyOverridePanel.svelte';
  import PolicyMergePanel from './views/PolicyMergePanel.svelte';
  import LogPanel from './views/LogPanel.svelte';
  import { client } from './lib/client.svelte';

  // 页面加载即按持久化配置构造实例：OAuth 回跳（?code&state）由 SDK 构造时消费。
  client.connect();

  const tabs = [
    { id: 'value', label: '单 slot 读写' },
    { id: 'subscribe', label: '订阅' },
    { id: 'concurrency', label: '并发写实验' },
    { id: 'cache', label: '缓存契约' },
    { id: 'slots', label: 'slot 列表' },
    { id: 'policy', label: '策略' },
  ] as const;
  type TabId = (typeof tabs)[number]['id'];
  let activeTab = $state<TabId>('value');
</script>

<main>
  <header class="row" style="justify-content: space-between;">
    <h1>SlotSync Playground</h1>
    <span class="muted">独立静态站点 · 只经 slotsyncjs SDK 打网关 · build <code>{__COMMIT_SHA__}</code></span>
  </header>

  <ConnectionPanel />
  <div class="workspace {client.status !== 'authenticated' ? 'anonymous' : ''}">
    <div class="workspace-main">
      {#if client.status === 'authenticated'}
        <nav class="tabs" aria-label="实验面板">
          {#each tabs as tab (tab.id)}
            <button
              type="button"
              class="tab {activeTab === tab.id ? 'active' : ''}"
              aria-pressed={activeTab === tab.id}
              onclick={() => (activeTab = tab.id)}
            >
              {tab.label}
            </button>
          {/each}
        </nav>
        <!-- 全部面板保持挂载，只隐藏非当前标签页：切换时订阅、草稿和运行中的实验都不会丢。 -->
        <div class="tabpanel" hidden={activeTab !== 'value'}><ValuePanel /></div>
        <div class="tabpanel" hidden={activeTab !== 'subscribe'}><SubscribePanel /></div>
        <div class="tabpanel" hidden={activeTab !== 'concurrency'}><ConcurrencyPanel /></div>
        <div class="tabpanel" hidden={activeTab !== 'cache'}><CachePanel /></div>
        <div class="tabpanel" hidden={activeTab !== 'slots'}><SlotsPanel /></div>
        <div class="tabpanel" hidden={activeTab !== 'policy'}>
          <PolicyMergePanel />
          <PolicyOverridePanel />
          <PolicyPanel />
        </div>
      {:else}
        <PolicyMergePanel />
        <section class="panel">
          <p class="muted" style="margin: 0;">
            登录并授权后，这里会出现 slot 列表、读写、条件写、订阅、缓存契约与策略等标签页实验面板；右侧操作日志始终可见。上方的「策略覆盖 · 合并流」可在登录前填写，随 authorize 提交为新建 cid 的初始策略。
          </p>
        </section>
      {/if}
    </div>
    <aside class="log-dock" aria-label="操作日志">
      <LogPanel />
    </aside>
  </div>
</main>
