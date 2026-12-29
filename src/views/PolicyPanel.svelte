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
  <h2>策略（只读）</h2>
  <p class="muted" style="margin: 0 0 8px;">
    policy.get() 返回当前生效策略；修改走上方的两个流程。
  </p>
  <button onclick={fetchPolicy}>policy.get()</button>
  {#if policyJson}
    <pre style="margin: 10px 0 0;">{policyJson}</pre>
  {/if}
</section>
