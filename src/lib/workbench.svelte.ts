export type ReadSource = 'network' | 'swr';

/** 工作台（读写）页共享状态：读取卡、写入卡、代码示例卡都读它。 */
class WorkbenchState {
  // sid 必须是单个路径段：不能含 '/'、'?'、'#' 等 URL 保留字符。
  sid = $state('player-current');
  /** 写入框草稿（JSON 文本或任意文本）。 */
  draft = $state('{\n  "progress": 129,\n  "trackId": "t-4821"\n}');
  /** 条件写的 maxRetries（null = SDK 默认 3）。 */
  maxRetries = $state<number | null>(null);
  /** 最近一次读取到的值；undefined = 还没读过，null = 不存在。 */
  value = $state<Uint8Array | null | undefined>(undefined);
  valueSid = $state<string | null>(null);
  source = $state<ReadSource | null>(null);
  readAt = $state<number | null>(null);
  busy = $state(false);
}

export const workbench = new WorkbenchState();
