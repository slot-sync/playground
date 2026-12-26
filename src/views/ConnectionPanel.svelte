<script lang="ts">
  import { client } from '../lib/client.svelte';

  let gatewayUrl = $state(client.gatewayUrl);
  let cid = $state(client.cid);

  async function login(): Promise<void> {
    // 输入框里的配置即当前意图：登录前先应用，有变更即重建实例，避免打到旧网关。
    const url = gatewayUrl.trim().replace(/\/+$/, '');
    const namespace = cid.trim();
    if (url !== client.gatewayUrl || namespace !== client.cid || !client.sync) {
      client.gatewayUrl = url;
      client.cid = namespace;
      client.connect();
    }
    // policy override 变更时，client.login() 会先登出清旧凭据、再以新 policy 重建并授权。
    await client.login();
  }

  const badgeClass = $derived(
    client.status === 'authenticated' ? 'badge ok' : client.status === 'expired' ? 'badge err' : 'badge',
  );
</script>

<section class="panel">
  <h2>连接与授权</h2>
  <div class="row">
    <label style="flex: 2; min-width: 240px;">
      网关地址（gatewayUrl）
      <input bind:value={gatewayUrl} placeholder="http://127.0.0.1:8080" />
    </label>
    <label style="flex: 1; min-width: 160px;">
      cid（应用命名空间）
      <input bind:value={cid} placeholder="playground" />
    </label>
    <button onclick={login} disabled={client.busy}>
      {client.busy ? '登录中…' : '登录 / 授权'}
    </button>
    <button class="secondary" onclick={() => client.logout()} disabled={client.status !== 'authenticated'}>
      登出
    </button>
    <span class={badgeClass}>{client.status}</span>
  </div>
  <p class="muted" style="margin-bottom: 0;">
    首次登录走 RFC 7591 动态注册（POST /oauth2/register）→ 网关 WebUI 登录/确认 → 回调换
    token。
  </p>
</section>
