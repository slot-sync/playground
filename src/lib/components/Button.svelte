<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
  import { cn } from '../utils';

  type Variant = 'primary' | 'secondary' | 'ghost' | 'destructive' | 'destructive-ghost';
  type Size = 'xs' | 'sm' | 'md';

  const BASE =
    'inline-flex select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/25 disabled:pointer-events-none disabled:opacity-50';

  const VARIANTS: Record<Variant, string> = {
    primary: 'border border-transparent bg-primary text-primary-foreground hover:bg-primary-hover',
    secondary: 'border border-border bg-card text-foreground hover:bg-muted',
    ghost: 'border border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
    destructive:
      'border border-destructive-border bg-transparent text-destructive hover:bg-danger-bg',
    'destructive-ghost':
      'border border-transparent text-destructive hover:bg-danger-bg',
  };

  const SIZES: Record<Size, string> = {
    xs: 'h-6 px-2 text-[11.5px]',
    sm: 'h-7 px-2.5 text-[12.5px]',
    md: 'h-8 px-3.5 text-[13px]',
  };

  type Props = {
    variant?: Variant;
    size?: Size;
    href?: string;
    target?: string;
    rel?: string;
    class?: string;
    children?: Snippet;
  } & Omit<HTMLButtonAttributes, 'children' | 'class' | 'target' | 'rel'>;

  let {
    variant = 'secondary',
    size = 'md',
    href,
    class: klass = '',
    children,
    ...rest
  }: Props = $props();
</script>

{#if href}
  <a href={href} class={cn(BASE, VARIANTS[variant], SIZES[size], klass)} {...(rest as HTMLAnchorAttributes)}>
    {@render children?.()}
  </a>
{:else}
  <button class={cn(BASE, VARIANTS[variant], SIZES[size], klass)} {...rest}>
    {@render children?.()}
  </button>
{/if}
