import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';
import { client } from './lib/client.svelte';
import { logs } from './lib/log.svelte';
import { initHighlighter } from './lib/shiki.svelte';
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

// shiki 单独成块、异步加载：先挂载页面，高亮就绪后代码块自动重渲染。
void initHighlighter().catch(() => undefined);
mount(App, { target });
