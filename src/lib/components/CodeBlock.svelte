<script lang="ts">
  import { highlighter } from '../shiki.svelte';
  import { cn } from '../utils';

  let {
    code,
    lang = 'text',
    class: klass = '',
  }: { code: string; lang?: 'json' | 'typescript' | 'text'; class?: string } = $props();

  // 语法高亮是异步就绪的：ready 之前先渲染纯文本 pre，就绪后自动重渲染。
  const html = $derived.by(() => {
    const instance = highlighter.instance;
    if (!instance || lang === 'text') return null;
    return instance.codeToHtml(code, {
      lang,
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: 'light',
    });
  });
</script>

{#if html}
  <div
    class={cn(
      '[&_pre]:m-0 [&_pre]:overflow-x-auto [&_pre]:px-3 [&_pre]:py-2.5 [&_pre]:font-mono [&_pre]:text-[12px] [&_pre]:leading-[1.65] [&_code]:font-mono',
      klass,
    )}
  >
    <!-- Shiki 的 codeToHtml 输出：代码文本已转义，样式来自固定的 github 主题。 -->
    <!-- eslint-disable-next-line svelte/no-at-html-tags -->
    {@html html}
  </div>
{:else}
  <pre
    class={cn(
      'm-0 overflow-x-auto px-3 py-2.5 font-mono text-[12px] leading-[1.65] whitespace-pre-wrap break-words',
      klass,
    )}
  >{code}</pre>
{/if}
