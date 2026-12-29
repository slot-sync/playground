import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

/** 构建时烧录 commit SHA（工作树不干净时加 -dirty 后缀），供页面核对构建版本。 */
function commitSha(): string {
  try {
    const sha = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
    // 只看已跟踪文件的改动；忽略未跟踪文件（CI/Vercel 构建环境会生成 .vercel 等目录，
    // 本机也会有 .openclaw/ 等工具目录，不应把构建标成 -dirty）。
    const dirty =
      execSync('git status --porcelain --untracked-files=no', { encoding: 'utf8' }).trim().length > 0;
    return dirty ? `${sha}-dirty` : sha;
  } catch {
    return 'unknown';
  }
}

/** 构建时烧录 SDK 版本，页面的代码示例卡直接显示，避免手抄版本号。 */
function sdkVersion(): string {
  try {
    const pkg = JSON.parse(
      readFileSync('node_modules/@slot-sync/slotsyncjs/package.json', 'utf8'),
    ) as { version?: string };
    return pkg.version ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

export default defineConfig({
  plugins: [svelte(), tailwindcss()],
  base: './',
  define: {
    __COMMIT_SHA__: JSON.stringify(commitSha()),
    __SDK_VERSION__: JSON.stringify(sdkVersion()),
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        // 重依赖各自成块：shiki / CodeMirror 本身是动态 import，这里再按库切分便于长缓存。
        codeSplitting: {
          groups: [
            { name: 'sdk', test: /node_modules[\\/](@slot-sync|zstd-codec)[\\/]/ },
            { name: 'shiki', test: /node_modules[\\/](shiki|@shikijs)[\\/]/ },
            { name: 'codemirror', test: /node_modules[\\/](@codemirror|@lezer)[\\/]/ },
            {
              name: 'ui-vendor',
              test: /node_modules[\\/](@lucide[\\/]svelte|bits-ui|clsx|tailwind-merge|svelte)[\\/]/,
            },
          ],
        },
      },
    },
  },
  server: {
    port: 5174,
  },
  preview: {
    port: 5174,
  },
});
