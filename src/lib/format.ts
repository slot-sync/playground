const strictDecoder = new TextDecoder('utf-8', { fatal: true });

export type ValueView =
  | { kind: 'unread' }
  | { kind: 'absent' }
  | { kind: 'json'; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'bytes'; text: string };

function hexPreview(bytes: Uint8Array): string {
  const head = Array.from(bytes.slice(0, 16))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join(' ');
  return `<${bytes.length} bytes> ${head}${bytes.length > 16 ? ' …' : ''}`;
}

/** 把 slot 值转成页面展示形态：JSON 美化、纯文本原样、二进制给十六进制摘要。 */
export function viewValue(value: Uint8Array | null | undefined): ValueView {
  if (value === undefined) return { kind: 'unread' };
  if (value === null) return { kind: 'absent' };
  let text: string;
  try {
    text = strictDecoder.decode(value);
  } catch {
    return { kind: 'bytes', text: hexPreview(value) };
  }
  try {
    return { kind: 'json', text: JSON.stringify(JSON.parse(text), null, 2) };
  } catch {
    return { kind: 'text', text };
  }
}

/** 日志响应体用：能解析成 JSON 就给对象，否则给文本或十六进制摘要。 */
export function valueToJson(value: Uint8Array | null | undefined): unknown {
  const view = viewValue(value);
  switch (view.kind) {
    case 'unread':
    case 'absent':
      return null;
    case 'json':
      return JSON.parse(view.text);
    default:
      return view.text;
  }
}

/** 单行摘要：JSON 值压成一行，纯文本加引号，不存在给占位文案。 */
export function describeValue(value: Uint8Array | null | undefined): string {
  if (value === undefined) return '(未读)';
  if (value === null) return '(不存在/已删除)';
  const view = viewValue(value);
  if (view.kind === 'json') return JSON.stringify(JSON.parse(view.text));
  if (view.kind === 'text' || view.kind === 'bytes') return JSON.stringify(view.text);
  return '(不存在/已删除)';
}

/** 写入框内容：合法 JSON 用对象形态进请求体，否则按原样文本。 */
export function draftToJson(draft: string): unknown {
  try {
    return JSON.parse(draft);
  } catch {
    return draft;
  }
}

export function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}
