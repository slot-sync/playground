<script lang="ts">
  import { Check, Copy } from '@lucide/svelte';
  import { cn } from '../utils';

  let {
    text,
    label = '复制',
    class: klass = '',
  }: { text: string; label?: string; class?: string } = $props();

  let copied = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
      clearTimeout(timer);
      timer = setTimeout(() => (copied = false), 1500);
    } catch {
      // 非安全上下文没有 clipboard API：不改状态，避免误报已复制
    }
  }

  $effect(() => () => clearTimeout(timer));
</script>

<button
  type="button"
  class={cn(
    'inline-flex h-6 items-center gap-1 rounded-[6px] px-1.5 text-[11.5px] text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/25',
    klass,
  )}
  aria-label={copied ? '已复制' : label}
  title={copied ? '已复制' : label}
  onclick={copy}
>
  {#if copied}
    <Check class="size-[13px]" aria-hidden="true" />
  {:else}
    <Copy class="size-[13px]" aria-hidden="true" />
  {/if}
  <span>{copied ? '已复制' : label}</span>
</button>
