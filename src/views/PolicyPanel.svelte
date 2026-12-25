<script lang="ts">
  import { client } from '../lib/client.svelte';
  import { describeError, log } from '../lib/log';

  let policyJson = $state('');

  async function fetchPolicy(): Promise<void> {
    const sync = client.sync;
    if (!sync) return;
    try {
      log('op', 'policy.get()');
      const policy = await sync.policy.get();
      policyJson = JSON.stringify(policy, null, 2);
      log('ok', 'policy.get() 完成');
    } catch (error) {
      log('err', `policy.get: ${describeError(error)}`);
    }
  }
</script>

<section class="panel">
  <h2>策略（数据面只读；修改仅限用户经网关 WebUI）</h2>
  <p class="muted" style="margin: 0 0 8px;">
    登录时应用侧 override（见上方「应用侧策略覆盖」面板）已随 authorize 发给网关并经用户确认；
    policy.get() 返回的即确认后的生效值，可与合并预览比对。
  </p>
  <button onclick={fetchPolicy}>policy.get()</button>
  {#if policyJson}
    <pre style="margin: 10px 0 0;">{policyJson}</pre>
  {/if}
</section>