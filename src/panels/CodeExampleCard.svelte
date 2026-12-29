<script lang="ts">
  import CodeBlock from '../lib/components/CodeBlock.svelte';
  import CopyButton from '../lib/components/CopyButton.svelte';
  import { client } from '../lib/client.svelte';
  import { buildExample } from '../lib/snippets';
  import { workbench } from '../lib/workbench.svelte';

  const code = $derived(
    buildExample({
      gatewayUrl: client.gatewayUrl,
      cid: client.cid,
      sid: workbench.sid,
      draft: workbench.draft,
    }),
  );
</script>

<section class="rounded-[10px] border border-border bg-card text-card-foreground" aria-labelledby="code-title">
  <div class="flex flex-col gap-3 p-4 sm:p-[18px]">
    <header class="flex flex-wrap items-start justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="text-[14px] font-semibold" id="code-title">代码示例</h2>
        <span class="rounded-[4px] border border-border px-1.5 font-mono text-[10px] leading-[16px] text-muted-foreground">
          TypeScript
        </span>
        <span
          class="rounded-[4px] border border-border bg-muted px-1.5 font-mono text-[10px] leading-[16px] text-muted-foreground"
          title="slotsyncjs SDK 版本"
        >
          slotsyncjs {__SDK_VERSION__}
        </span>
      </div>
      <CopyButton text={code} label="复制" />
    </header>
    <div class="overflow-hidden rounded-[8px] border border-code-border bg-code-bg">
      <CodeBlock {code} lang="typescript" />
    </div>
    <p class="text-[12px] leading-relaxed text-muted-foreground">
      示例随上面的 Slot 与写入内容实时生成；首次连接需要 <code class="font-mono">redirectUri</code> 指向站点根路径。
    </p>
  </div>
</section>
