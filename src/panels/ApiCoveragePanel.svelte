<script lang="ts">
  interface Row {
    capability: string;
    where: string;
  }

  const rows: Row[] = [
    { capability: 'createSlotSync(options)', where: '连接页（gatewayUrl / cid / redirectUri）；缓存页「应用并重建实例」' },
    { capability: 'createSlotSync({ policy })', where: '连接页「新建 cid 的初始策略」→ 随 authorize 提交' },
    { capability: 'createSlotSync({ cache })', where: '缓存页 cache.maxEntries / maxBytes' },
    { capability: 'auth.login()', where: '连接页「登录 / 授权」' },
    { capability: 'auth.logout()', where: '连接条「登出」' },
    { capability: 'get(sid)', where: '工作台 读取 卡「get 网络读」' },
    { capability: 'getSWR(sid)', where: '工作台 读取 卡「getSWR 读缓存」' },
    { capability: 'put(sid, value)', where: '工作台 写入 卡「写入 put」' },
    { capability: 'delete(sid)', where: '工作台 写入 卡「删除 delete」' },
    { capability: 'putConditional(sid, merge, options)', where: '工作台 写入 卡「条件写 putConditional」+ 重试上限' },
    { capability: 'deleteConditional(sid, predicate, options)', where: '工作台 写入 卡「条件删除 deleteConditional」' },
    { capability: 'subscribe(sid, listener)', where: '订阅 页订阅 / 退订' },
    { capability: 'list(range?)', where: 'slot 列表 页「拉取本页」/「只取 total」' },
    { capability: 'policy.get()', where: '策略 页自动预填与「当前生效策略」' },
    { capability: 'policyEditUrl(options)', where: '策略 页「打开 WebUI 策略覆盖页面」' },
    { capability: 'on(offline / online / scope-denied / cid-deleted / auth-expired)', where: '全局 SDK 事件 → 操作日志' },
  ];
</script>

<section class="rounded-[10px] border border-border bg-card text-card-foreground" aria-labelledby="api-title">
  <div class="flex flex-col gap-3 p-4 sm:p-[18px]">
    <header class="flex flex-wrap items-baseline gap-2">
      <h2 class="text-[14px] font-semibold" id="api-title">API 覆盖</h2>
      <span class="font-mono text-[11.5px] text-muted-foreground">@slot-sync/slotsyncjs {__SDK_VERSION__}</span>
    </header>
    <p class="text-[12px] leading-relaxed text-muted-foreground">
      按 SDK 最细粒度接口列出对应的页面入口；所有调用只经 slotsyncjs 打网关，日志与代码示例随当前表单值实时生成。
    </p>
    <div class="overflow-x-auto rounded-[8px] border border-border">
      <table class="w-full text-left text-[12.5px]">
        <thead class="text-[11.5px] text-muted-foreground">
          <tr class="border-b border-border">
            <th class="px-2.5 py-1.5 font-medium">SDK 能力</th>
            <th class="px-2.5 py-1.5 font-medium">页面入口</th>
          </tr>
        </thead>
        <tbody>
          {#each rows as row (row.capability)}
            <tr class="border-b border-border last:border-b-0">
              <td class="px-2.5 py-1.5 font-mono text-[12px] whitespace-nowrap">{row.capability}</td>
              <td class="px-2.5 py-1.5 text-muted-foreground">{row.where}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </div>
</section>
