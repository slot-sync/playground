import { execSync } from 'node:child_process';
import { svelte } from '@sveltejs/vite-plugin-svelte';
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

export default defineConfig({
  plugins: [svelte()],
  base: './',
  define: {
    __COMMIT_SHA__: JSON.stringify(commitSha()),
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 5174,
  },
  preview: {
    port: 5174,
  },
});