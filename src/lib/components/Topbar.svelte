<script lang="ts">
  import { Monitor, Moon, Sun } from '@lucide/svelte';
  import logoDark from '../../assets/logo-dark.png';
  import logoLight from '../../assets/logo-light.png';
  import { THEME_LABELS, theme } from '../theme.svelte';

  const ThemeIcon = $derived(theme.mode === 'light' ? Sun : theme.mode === 'dark' ? Moon : Monitor);

  const iconButton =
    'inline-flex size-8 items-center justify-center rounded-[8px] border border-transparent text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/25';
</script>

<header class="sticky top-0 z-40 border-b border-border bg-[var(--topbar-bg)] backdrop-blur">
  <div class="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">
    <div class="flex min-w-0 items-center gap-2.5">
      <span class="relative inline-flex size-7 shrink-0" aria-hidden="true">
        <img class="size-7 dark:hidden" src={logoLight} alt="" />
        <img class="hidden size-7 dark:block" src={logoDark} alt="" />
        <span
          class="absolute -right-1 -bottom-1 inline-flex size-3.5 items-center justify-center rounded-[4px] bg-primary text-primary-foreground ring-2 ring-[var(--topbar-bg)]"
        >
          <svg viewBox="0 0 24 24" class="size-2.5 fill-current" aria-hidden="true">
            <path d="M8 5v14l11-7z" />
          </svg>
        </span>
      </span>
      <h1 class="truncate text-[15px] font-semibold tracking-tight">SlotSync Playground</h1>
      <span class="hidden font-mono text-[11px] text-muted-foreground sm:inline">build {__COMMIT_SHA__}</span>
    </div>

    <div class="flex shrink-0 items-center gap-1">
      <a
        class={iconButton}
        href="https://github.com/slot-sync/playground"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="在 GitHub 查看仓库"
        title="GitHub 仓库"
      >
        <svg class="size-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 0-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.3-3.1-.2-.4-.6-1.6 0-3.2 0 0 1-.3 3.4 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.8 0 3.2.9.8 1.3 1.9 1.3 3.2 0 4.6-2.8 5.6-5.5 5.9.5.4.9 1.1.9 2.2v3.3c0 .3.1.7.8.6A12 12 0 0 0 12 .3"
          />
        </svg>
      </a>
      <button
        type="button"
        class={iconButton}
        onclick={() => theme.cycle()}
        aria-label={`主题：${THEME_LABELS[theme.mode]}，点击切换`}
        title={`主题：${THEME_LABELS[theme.mode]}`}
      >
        <ThemeIcon class="size-4" aria-hidden="true" />
      </button>
    </div>
  </div>
</header>
