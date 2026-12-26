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
    policy.get() 返回网关当前生效的策略。应用侧「策略覆盖」里填的 policy 只在授权时新建 cid 的情况下
    作为初始策略生效，且需用户确认；已登记的 cid 沿用已保存的策略，不会因 authorize 参数改变
    （要改请到网关账户设置里改）。因此未新建 cid 时这里的值与上方合并预览不一致属于正常，以本接口返回为准。
  </p>
  <button onclick={fetchPolicy}>policy.get()</button>
  {#if policyJson}
    <pre style="margin: 10px 0 0;">{policyJson}</pre>
  {/if}
</section>
