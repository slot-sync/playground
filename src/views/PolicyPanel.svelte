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
    policy.get() 返回网关当前生效的策略。两条修改路径：「合并流」只在<strong>新建
    cid</strong> 时经 authorize 确认页设定初始策略；「WebUI 预填流」用于修改<strong>已登记
    cid</strong> 的策略，需在 WebUI 里保存后才生效。
  </p>
  <button onclick={fetchPolicy}>policy.get()</button>
  {#if policyJson}
    <pre style="margin: 10px 0 0;">{policyJson}</pre>
  {/if}
</section>