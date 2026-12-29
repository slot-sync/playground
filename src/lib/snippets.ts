/** 用当前表单值生成的 TypeScript 示例（页面内实时更新，可复制）。 */
export interface ExampleInput {
  gatewayUrl: string;
  cid: string;
  sid: string;
  draft: string;
}

/** 把写入框内容变成代码里的字面量：合法 JSON 就美化，否则当字符串字面量。 */
export function draftLiteral(draft: string): string {
  try {
    return JSON.stringify(JSON.parse(draft), null, 2);
  } catch {
    return JSON.stringify(draft);
  }
}

function quote(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

export function buildExample(input: ExampleInput): string {
  const sid = quote(input.sid);
  const value = draftLiteral(input.draft);
  const literal = value.includes('\n') ? value.replace(/\n/g, '\n  ') : value;
  return [
    "import { createSlotSync } from '@slot-sync/slotsyncjs';",
    '',
    'const sync = createSlotSync({',
    `  gatewayUrl: ${quote(input.gatewayUrl)},`,
    `  cid: ${quote(input.cid)},`,
    "  redirectUri: location.origin + '/',",
    '});',
    '',
    'await sync.auth.login(); // 首次登录：动态注册 → authorize 跳转',
    '',
    `const value = await sync.get(${sid}); // 直连网关读最新值`,
    `const cached = await sync.getSWR(${sid}); // 先回缓存值，后台刷新`,
    '',
    `await sync.put(${sid}, ${literal});`,
    '',
    '// 乐观合并：412 冲突时自动重读并重跑 merge',
    `await sync.putConditional(${sid}, (old, attempts) => nextValue(old, attempts));`,
  ].join('\n');
}
