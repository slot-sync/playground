<script lang="ts">
  import { LogIn } from '@lucide/svelte';
  import Button from './Button.svelte';
  import RetentionOverrideFields from './RetentionOverrideFields.svelte';
  import { client } from '../client.svelte';
  import { fieldLabelClass, monoInputClass } from '../styles';

  let gatewayUrl = $state(client.gatewayUrl);
  let cid = $state(client.cid);

  const steps = ['填写网关地址与应用', '跳转网关登录并确认', '自动回跳拿到令牌'];

  function submit(event: SubmitEvent): void {
    event.preventDefault();
    const url = gatewayUrl.trim().replace(/\/+$/, '');
    const namespace = cid.trim();
    if (!url || !namespace) return;
    // 输入框里的配置即当前意图：有变更先重建实例，避免打到旧网关。
    if (url !== client.gatewayUrl || namespace !== client.cid || !client.sync) {
      client.gatewayUrl = url;
      client.cid = namespace;
      client.connect();
    }
    void client.login();
  }
</script>

<div class="mx-auto max-w-[440px]">
  {#if client.status === 'expired'}
    <p class="mb-3 rounded-[8px] border border-danger-border bg-danger-bg px-3 py-2 text-[12.5px] text-destructive">
      令牌已过期（refresh 被拒），重新登录即可继续；本地值缓存已被清空。
    </p>
  {/if}

  <section class="rounded-[12px] border border-border bg-card px-5 py-6 shadow-xs sm:px-6">
    <span
      class="inline-flex size-9 items-center justify-center rounded-[10px] border border-primary-border bg-primary-bg text-primary"
      aria-hidden="true"
    >
      <LogIn class="size-[18px]" />
    </span>
    <h2 class="mt-3 text-[17px] font-semibold tracking-tight">连接并授权</h2>
    <p class="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
      输入网关地址与应用 ID，首次登录会动态注册客户端并跳转网关确认，完成后自动回跳。
    </p>

    <form class="mt-5 flex flex-col gap-3" onsubmit={submit} novalidate>
      <label class="flex flex-col gap-1.5">
        <span class={fieldLabelClass}>网关地址</span>
        <input
          class={monoInputClass}
          type="url"
          bind:value={gatewayUrl}
          placeholder="http://127.0.0.1:8080"
          spellcheck="false"
          autocomplete="off"
          autocapitalize="off"
        />
      </label>
      <label class="flex flex-col gap-1.5">
        <span class={fieldLabelClass}>应用 ID（cid）</span>
        <input
          class={monoInputClass}
          type="text"
          bind:value={cid}
          placeholder="playground"
          spellcheck="false"
          autocomplete="off"
          autocapitalize="off"
        />
      </label>
      <Button variant="primary" type="submit" disabled={client.busy} class="mt-1 w-full">
        {client.busy ? '登录中…' : '登录 / 授权'}
      </Button>
    </form>

    <ol class="mt-5 flex flex-col gap-1.5 border-t border-border pt-4 text-[12px] text-muted-foreground">
      {#each steps as step, index (step)}
        <li class="flex items-center gap-2">
          <span
            class="inline-flex size-[18px] shrink-0 items-center justify-center rounded-full border border-border text-[10.5px] font-semibold text-muted-foreground"
            aria-hidden="true">{index + 1}</span
          >
          {step}
        </li>
      {/each}
    </ol>

    <details class="mt-4 border-t border-border pt-3">
      <summary class="cursor-pointer text-[12.5px] font-medium text-muted-foreground select-none">
        新建 cid 的初始策略（可选）
      </summary>
      <p class="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
        留空即用 SDK 默认策略；填写后与默认值浅合并，随 authorize 提交，仅在网关确认页确认新建 cid 时生效，对已登记的 cid 无效。
      </p>
      <div class="mt-2.5">
        <RetentionOverrideFields />
      </div>
    </details>
  </section>
</div>
