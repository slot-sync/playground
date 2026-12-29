<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '../utils';

  type Tone = 'neutral' | 'success' | 'info' | 'danger' | 'primary';

  const TONES: Record<Tone, string> = {
    neutral: 'border-border bg-muted text-muted-foreground',
    success: 'border-success-border bg-success-bg text-success',
    info: 'border-info-border bg-info-bg text-info',
    danger: 'border-danger-border bg-danger-bg text-destructive',
    primary: 'border-primary-border bg-primary-bg text-primary',
  };

  let {
    tone = 'neutral',
    dot = false,
    class: klass = '',
    children,
  }: { tone?: Tone; dot?: boolean; class?: string; children?: Snippet } = $props();
</script>

<span
  class={cn(
    'inline-flex h-[19px] items-center gap-1.5 rounded-[5px] border px-1.5 text-[11px] leading-none font-medium whitespace-nowrap',
    TONES[tone],
    klass,
  )}
>
  {#if dot}
    <span class="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true"></span>
  {/if}
  {@render children?.()}
</span>
