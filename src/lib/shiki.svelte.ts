import type { HighlighterCore } from 'shiki/core';

/**
 * 只加载页面用到的 2 种语言 + 2 套主题，避免把 shiki 全量语言包打进产物；
 * shiki 走动态 import 单独成块，不拖首屏。用 JS 正则引擎（不引 oniguruma wasm）。
 */
export const highlighter = $state<{ instance: HighlighterCore | null }>({ instance: null });

let loading: Promise<void> | null = null;

export function initHighlighter(): Promise<void> {
  if (highlighter.instance) return Promise.resolve();
  loading ??= (async () => {
    const [
      { createHighlighterCore },
      { createJavaScriptRegexEngine },
      json,
      typescript,
      githubLight,
      githubDark,
    ] = await Promise.all([
      import('shiki/core'),
      import('shiki/engine/javascript'),
      import('shiki/dist/langs/json.mjs'),
      import('shiki/dist/langs/typescript.mjs'),
      import('shiki/dist/themes/github-light.mjs'),
      import('shiki/dist/themes/github-dark.mjs'),
    ]);
    highlighter.instance = await createHighlighterCore({
      themes: [githubLight.default, githubDark.default],
      langs: [typescript.default, json.default],
      engine: createJavaScriptRegexEngine(),
    });
  })();
  return loading;
}
