import { createHighlighterCore, type HighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import json from 'shiki/dist/langs/json.mjs';
import typescript from 'shiki/dist/langs/typescript.mjs';
import githubDark from 'shiki/dist/themes/github-dark.mjs';
import githubLight from 'shiki/dist/themes/github-light.mjs';

let instance: HighlighterCore | null = null;

/**
 * 只加载页面用到的 2 种语言 + 2 套主题，避免把 shiki 全量语言包打进产物。
 * 用 JS 正则引擎（不引 oniguruma wasm）：这几种语言的语法在 JS 引擎下足够用，也省掉 wasm 加载。
 */
export async function initHighlighter(): Promise<void> {
  if (instance) return;
  instance = await createHighlighterCore({
    themes: [githubLight, githubDark],
    langs: [typescript, json],
    engine: createJavaScriptRegexEngine(),
  });
}

export function getHighlighter(): HighlighterCore | null {
  return instance;
}
