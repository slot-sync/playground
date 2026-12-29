<script lang="ts">
  import { Tabs } from 'bits-ui';
  import ConnBar from './lib/components/ConnBar.svelte';
  import ConnectView from './lib/components/ConnectView.svelte';
  import LogPanel from './lib/components/LogPanel.svelte';
  import Topbar from './lib/components/Topbar.svelte';
  import ApiCoveragePanel from './panels/ApiCoveragePanel.svelte';
  import CachePanel from './panels/CachePanel.svelte';
  import ConcurrencyPanel from './panels/ConcurrencyPanel.svelte';
  import PolicyPanel from './panels/PolicyPanel.svelte';
  import SlotsPanel from './panels/SlotsPanel.svelte';
  import SubscribePanel from './panels/SubscribePanel.svelte';
  import WorkbenchPanel from './panels/WorkbenchPanel.svelte';
  import { client } from './lib/client.svelte';

  // 页面加载即按持久化配置构造实例：OAuth 回跳（?code&state）由 SDK 构造时消费。
  client.connect();

  const tabs = [
    { id: 'workbench', label: '工作台（读写）' },
    { id: 'subscribe', label: '订阅' },
    { id: 'concurrency', label: '并发写' },
    { id: 'cache', label: '缓存' },
    { id: 'slots', label: 'slot 列表' },
    { id: 'policy', label: '策略' },
    { id: 'api', label: 'API 覆盖' },
  ] as const;
  type TabId = (typeof tabs)[number]['id'];
  let active = $state<TabId>('workbench');

  const tabTrigger =
    'relative inline-flex h-9 shrink-0 items-center px-2.5 text-[13px] whitespace-nowrap text-muted-foreground transition-colors outline-none after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-primary after:opacity-0 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/25 data-[state=active]:text-foreground data-[state=active]:after:opacity-100';
</script>

<div class="flex min-h-screen flex-col">
  <Topbar />

  <main class="mx-auto w-full max-w-[1200px] flex-1 px-4 pb-16 sm:px-6">
    {#if client.status === 'authenticated'}
      <div class="pt-4">
        <ConnBar />
      </div>

      <Tabs.Root
        value={active}
        onValueChange={(value) => (active = value as TabId)}
        class="mt-3 flex flex-col"
      >
        <Tabs.List class="scroll-thin flex items-center gap-1 overflow-x-auto border-b border-border">
          {#each tabs as tab (tab.id)}
            <Tabs.Trigger value={tab.id} class={tabTrigger}>{tab.label}</Tabs.Trigger>
          {/each}
        </Tabs.List>

        <!-- 全部面板保持挂载（bits-ui 只给非当前页加 hidden）：切换时订阅、草稿和运行中的实验都不会丢。 -->
        <div class="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div class="min-w-0">
            <Tabs.Content value="workbench"><WorkbenchPanel /></Tabs.Content>
            <Tabs.Content value="subscribe"><SubscribePanel /></Tabs.Content>
            <Tabs.Content value="concurrency"><ConcurrencyPanel /></Tabs.Content>
            <Tabs.Content value="cache"><CachePanel /></Tabs.Content>
            <Tabs.Content value="slots"><SlotsPanel /></Tabs.Content>
            <Tabs.Content value="policy"><PolicyPanel /></Tabs.Content>
            <Tabs.Content value="api"><ApiCoveragePanel /></Tabs.Content>
          </div>

          <aside class="min-w-0 lg:sticky lg:top-[72px]" aria-label="操作日志">
            <LogPanel />
          </aside>
        </div>
      </Tabs.Root>
    {:else}
      <div class="pt-10 sm:pt-16">
        <ConnectView />
      </div>
    {/if}
  </main>
</div>
