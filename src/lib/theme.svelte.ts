export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

/** 与 index.html 首帧内联脚本共用的 key。 */
export const THEME_STORAGE_KEY = 'slotsync.playground.theme';
const ORDER: readonly ThemeMode[] = ['system', 'light', 'dark'];

export const THEME_LABELS: Record<ThemeMode, string> = {
  system: '跟随系统',
  light: '浅色',
  dark: '深色',
};

function readStoredMode(): ThemeMode {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'system' || raw === 'light' || raw === 'dark') return raw;
  } catch {
    // 隐私模式等场景读不到 localStorage：按跟随系统处理
  }
  return 'system';
}

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false;
}

/** 主题三态：跟随系统 / 浅色 / 深色；单按钮点击按 system → light → dark 循环。 */
class ThemeState {
  mode = $state<ThemeMode>(readStoredMode());
  resolved = $state<ResolvedTheme>('light');

  constructor() {
    this.apply();
    if (typeof window !== 'undefined' && window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (this.mode === 'system') this.apply();
      });
    }
  }

  apply(): void {
    const resolved = this.mode === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : this.mode;
    this.resolved = resolved;
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.dataset.themeMode = this.mode;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, this.mode);
    } catch {
      // 持久化失败不影响当前会话
    }
  }

  set(mode: ThemeMode): void {
    this.mode = mode;
    this.apply();
  }

  cycle(): void {
    const index = ORDER.indexOf(this.mode);
    this.set(ORDER[(index + 1) % ORDER.length]);
  }
}

export const theme = new ThemeState();
