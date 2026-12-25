import { app, BrowserWindow } from 'electron';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const distDir = resolve(__dirname, '..', 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
};

function startStaticServer(root, port) {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      let pathname = decodeURIComponent(url.pathname);
      if (pathname === '/') pathname = '/index.html';
      // 防目录穿越：解析后必须仍在 root 之内（含 root 的兄弟目录前缀，如 dist-evil）
      const filePath = normalize(join(root, pathname));
      if (filePath !== root && !filePath.startsWith(root + sep)) {
        res.writeHead(403).end();
        return;
      }
      const data = await readFile(filePath);
      res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] ?? 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    }
  });
  return new Promise((resolvePromise, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolvePromise(server));
  });
}

/** 从 startPort 起找第一个能 bind 的端口；只有自己 bind 成功的 socket 才会被拿去 loadURL。 */
async function listenFirstFree(root, startPort, attempts = 10) {
  let port = startPort;
  for (let i = 0; i < attempts; i += 1, port += 1) {
    try {
      const server = await startStaticServer(root, port);
      return { server, port };
    } catch (error) {
      if (error?.code !== 'EADDRINUSE') throw error;
    }
  }
  throw new Error(`端口 ${startPort}–${port - 1} 都被占用，可用 PLAYGROUND_PORT 指定起始端口`);
}

let server;
let win;

async function createWindow() {
  if (!existsSync(join(distDir, 'index.html'))) {
    throw new Error(`未找到构建产物：${distDir}/index.html，请先执行 pnpm build`);
  }
  // 端口占用时端口顺延（EADDRINUSE → 试下一个）；load 的地址来自自己刚 bind 的 socket，
  // 不会误连到别人的 server。端口变化会让 redirect_uri 变化，SDK 会重新动态注册 client。
  if (!server) {
    const startPort = Number(process.env.PLAYGROUND_PORT ?? 44173);
    const bound = await listenFirstFree(distDir, startPort);
    server = bound.server;
    const origin = `http://127.0.0.1:${bound.port}`;
    console.log(`[playground] serving ${origin}`);

    win = new BrowserWindow({
      width: 1200,
      height: 900,
      title: `SlotSync Playground — ${origin}`,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    win.loadURL(origin);
    win.on('closed', () => {
      win = null;
    });
  } else if (!win) {
    const boundPort = server.address().port;
    const origin = `http://127.0.0.1:${boundPort}`;
    win = new BrowserWindow({
      width: 1200,
      height: 900,
      title: `SlotSync Playground — ${origin}`,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    win.loadURL(origin);
    win.on('closed', () => {
      win = null;
    });
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  });

  app.whenReady().then(createWindow).catch((error) => {
    console.error(error);
    app.quit();
  });

  app.on('window-all-closed', () => {
    server?.close();
    server = null;
    app.quit();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
}