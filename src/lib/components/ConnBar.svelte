<script lang="ts">
  import Button from './Button.svelte';
  import { client } from '../client.svelte';

  const connected = $derived(client.status === 'authenticated');
  const label = $derived(
    client.status === 'authenticated'
      ? '已连接'
      : client.status === 'expired'
        ? '令牌已过期'
        : '未连接',
  );
</script>

<section
  class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[10px] border border-border bg-card px-3.5 py-2.5"
  aria-label="连接状态"
>
  <div class="flex min-w-0 flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[12.5px]">
    <span class={connected ? 'inline-flex items-center gap-2 text-success' : 'inline-flex items-center gap-2 text-destructive'}>
      <span class="size-2 rounded-full bg-current" aria-hidden="true"></span>
      {label}
    </span>
    <span class="h-3.5 w-px bg-border" aria-hidden="true"></span>
    <span class="flex min-w-0 items-center gap-1.5">
      <span class="text-muted-foreground">网关</span>
      <span class="truncate font-mono text-[12px]">{client.gatewayUrl}</span>
    </span>
    <span class="flex items-center gap-1.5">
      <span class="text-muted-foreground">应用</span>
      <span class="truncate font-mono text-[12px]">{client.cid}</span>
    </span>
  </div>
  <div class="flex shrink-0 items-center gap-1.5">
    <Button size="sm" variant="ghost" disabled={client.status === 'anonymous'} onclick={() => void client.logout()}>
      登出
    </Button>
    <Button size="sm" variant="secondary" onclick={() => client.reconnect()}>重新连接</Button>
  </div>
</section>
