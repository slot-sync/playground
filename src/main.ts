import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';
import { client } from './lib/client.svelte';
import { logs } from './lib/log.svelte';
import { initHighlighter } from './lib/shiki';
import { theme } from './lib/theme.svelte';
import { workbench } from './lib/workbench.svelte';

const target = document.getElementById('app');
if (!target) {
  throw new Error('缺少 #app 挂载点');
}

// 开发模式：控制台里可手动摆状态（例如把 status 设成 authenticated 看已连接界面）。
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__playgroundDev = { client, workbench, logs, theme };
}

// Shiki 语言包较大：先加载再做首屏渲染，避免代码块先闪一下纯文本。
void initHighlighter()
  .catch(() => undefined)
  .then(() => {
    mount(App, { target });
  });
