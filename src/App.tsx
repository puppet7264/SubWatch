import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { findAdapter } from "./adapters/registry";
import { calculateRemaining, formatBytes } from "./lib/usage";
import {
  createVault,
  deleteVault,
  hasVault,
  saveVaultPayload,
  unlockVault,
  validateSubscriptionUrl,
  type VaultSession,
} from "./lib/security";
import type { ManagedSubscription, UsageSnapshot } from "./types";

function safeHasVault(): boolean {
  try { return hasVault(); } catch { return false; }
}

function expiryText(timestamp: number | null | undefined): string {
  if (!timestamp) return "未提供到期时间";
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return "到期时间格式无法识别";
  const expired = timestamp <= Date.now();
  return `${date.toLocaleString("zh-CN", { hour12: false })}${expired ? "（已到期）" : ""}`;
}

function lastChecked(timestamp: number | undefined): string {
  return timestamp ? new Date(timestamp).toLocaleString("zh-CN", { hour12: false }) : "尚未查询";
}

function cleanError(error: unknown): string {
  if (error instanceof Error && /^服务返回 HTTP \d+。$/.test(error.message)) return error.message;
  return "请求失败。请检查网络、HTTPS 与服务端 CORS 设置；没有通过代理服务器转发。";
}

function snapshotHasData(snapshot: UsageSnapshot): boolean {
  return snapshot.uploadedBytes !== null || snapshot.downloadedBytes !== null ||
    snapshot.totalBytes !== null || snapshot.expiresAt !== null;
}

export default function App() {
  const [vaultExists, setVaultExists] = useState(safeHasVault);
  const [session, setSession] = useState<VaultSession | null>(null);
  const [accounts, setAccounts] = useState<ManagedSubscription[]>([]);
  const [passphrase, setPassphrase] = useState("");
  const [vaultError, setVaultError] = useState("");
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [bulkText, setBulkText] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshingIds, setRefreshingIds] = useState<string[]>([]);

  const totalSubscriptions = accounts.length;
  const withExpiry = useMemo(() => accounts.filter((item) => item.snapshot?.expiresAt).length, [accounts]);

  async function unlockOrCreate(event: FormEvent) {
    event.preventDefault();
    setVaultError("");
    setBusy(true);
    try {
      if (vaultExists) {
        const result = await unlockVault(passphrase);
        const recovered = Array.isArray(result.payload) ? result.payload as ManagedSubscription[] : [];
        setAccounts(recovered);
        setSession(result.session);
      } else {
        const created = await createVault(passphrase);
        setAccounts([]);
        setSession(created);
        setVaultExists(true);
      }
      setPassphrase("");
    } catch (error) {
      setVaultError(error instanceof Error ? error.message : "无法打开本地保险库。");
    } finally {
      setBusy(false);
    }
  }

  async function persist(next: ManagedSubscription[]) {
    if (!session) return;
    await saveVaultPayload(session, next);
    setAccounts(next);
  }

  function parseBulk(): { accepted: ManagedSubscription[]; rejected: string[] } {
    const accepted: ManagedSubscription[] = [];
    const rejected: string[] = [];
    const known = new Set(accounts.map((account) => account.url));
    for (const [index, raw] of bulkText.split(/\r?\n/).entries()) {
      const line = raw.trim();
      if (!line) continue;
      const divider = line.indexOf("|");
      const label = divider >= 0 ? line.slice(0, divider).trim() : "";
      const candidate = divider >= 0 ? line.slice(divider + 1).trim() : line;
      try {
        const validUrl = validateSubscriptionUrl(candidate).href;
        if (known.has(validUrl)) {
          rejected.push(`第 ${index + 1} 行：重复地址已跳过`);
          continue;
        }
        known.add(validUrl);
        accepted.push({ id: crypto.randomUUID(), name: label || `订阅 ${accounts.length + accepted.length + 1}`, url: validUrl });
      } catch (error) {
        rejected.push(`第 ${index + 1} 行：${error instanceof Error ? error.message : "地址无效"}`);
      }
    }
    return { accepted, rejected };
  }

  async function addOne(event: FormEvent) {
    event.preventDefault();
    setNotice("");
    try {
      const validUrl = validateSubscriptionUrl(url).href;
      if (accounts.some((item) => item.url === validUrl)) throw new Error("这个订阅地址已经添加过了。");
      const next = [...accounts, { id: crypto.randomUUID(), name: name.trim() || `订阅 ${accounts.length + 1}`, url: validUrl }];
      await persist(next);
      setName("");
      setUrl("");
      setNotice("已加密保存到本机。");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "添加失败。");
    }
  }

  async function addBulk(event: FormEvent) {
    event.preventDefault();
    const { accepted, rejected } = parseBulk();
    if (accepted.length === 0) {
      setNotice(rejected.join("；") || "请先粘贴订阅地址。");
      return;
    }
    try {
      await persist([...accounts, ...accepted]);
      setBulkText("");
      setNotice(`已添加 ${accepted.length} 条。${rejected.length ? `未添加：${rejected.join("；")}` : ""}`);
    } catch {
      setNotice("保存失败，数据仍在当前页面内存中，请检查浏览器本地存储空间。");
    }
  }

  async function querySubscription(item: ManagedSubscription): Promise<ManagedSubscription> {
    try {
      const parsedUrl = validateSubscriptionUrl(item.url);
      const adapter = findAdapter(parsedUrl);
      if (!adapter) throw new Error("当前没有匹配的适配器。");
      const snapshot = await adapter.query(parsedUrl);
      return snapshotHasData(snapshot)
        ? { ...item, snapshot, error: undefined }
        : { ...item, snapshot, error: "响应中未发现可识别的用量/到期信息头。" };
    } catch (error) {
      return { ...item, error: cleanError(error) };
    }
  }

  async function refreshOne(id: string) {
    if (busy) return;
    setBusy(true);
    setRefreshingIds([id]);
    setNotice("");
    try {
      const current = accounts.find((item) => item.id === id);
      if (!current) return;
      const result = await querySubscription(current);
      await persist(accounts.map((item) => item.id === id ? result : item));
    } catch {
      setNotice("更新失败，无法写入本地保险库。");
    } finally {
      setRefreshingIds([]);
      setBusy(false);
    }
  }

  async function refreshAll() {
    if (busy || accounts.length === 0) return;
    setBusy(true);
    setRefreshingIds(accounts.map((item) => item.id));
    setNotice("");
    try {
      const results: ManagedSubscription[] = [];
      for (let index = 0; index < accounts.length; index += 3) {
        const group = accounts.slice(index, index + 3);
        results.push(...await Promise.all(group.map(querySubscription)));
      }
      await persist(results);
      setNotice(`已检查 ${results.length} 条订阅。`);
    } catch {
      setNotice("更新失败，无法写入本地保险库。");
    } finally {
      setRefreshingIds([]);
      setBusy(false);
    }
  }

  async function removeOne(id: string) {
    const item = accounts.find((account) => account.id === id);
    if (!item || !window.confirm(`从本机移除「${item.name}」？`)) return;
    try { await persist(accounts.filter((account) => account.id !== id)); }
    catch { setNotice("移除失败，请检查浏览器本地存储空间。"); }
  }

  async function lockVault() {
    setSession(null);
    setAccounts([]);
    setName(""); setUrl(""); setBulkText("");
  }

  async function wipeVault() {
    if (!window.confirm("将永久删除此浏览器中的保险库和全部订阅记录，且无法恢复。确定继续？")) return;
    if (!window.confirm("再次确认：你已备份需要保留的订阅地址，并要清空本机数据？")) return;
    await deleteVault();
    setSession(null); setAccounts([]); setVaultExists(false); setNotice("本机保险库已删除。");
  }

  if (!session) {
    return <main className="auth-shell">
      <div className="brand-mark">S</div>
      <p className="eyebrow">LOCAL-FIRST · SUBWATCH</p>
      <h1>{vaultExists ? "解锁你的本地保险库" : "创建本地保险库"}</h1>
      <p className="auth-copy">订阅地址会在这台设备上加密保存。保险库密码不会上传，也无法找回。</p>
      <form className="vault-form" onSubmit={unlockOrCreate}>
        <label htmlFor="vault-password">保险库密码</label>
        <input id="vault-password" type="password" autoComplete={vaultExists ? "current-password" : "new-password"}
          minLength={12} required value={passphrase} onChange={(event) => setPassphrase(event.target.value)}
          placeholder="至少 12 位，请自行妥善保存" />
        {vaultError && <p className="error-note" role="alert">{vaultError}</p>}
        <button className="primary-button" type="submit" disabled={busy}>{busy ? "处理中…" : vaultExists ? "解锁" : "创建保险库"}</button>
      </form>
      <div className="auth-footnote"><span className="secure-dot" /> AES-GCM 加密 · 数据只保存在当前浏览器</div>
      <p className="auth-small">忘记保险库密码无法恢复数据。不要在共享设备上保存订阅链接。</p>
    </main>;
  }

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="brand-mark small">S</div><div><strong>SubWatch</strong><span>订阅用量管家</span></div></div>
      <div className="top-actions"><span className="local-badge"><i /> 本机加密</span><button className="text-button" onClick={lockVault}>锁定</button></div>
    </header>

    <main className="main-content">
      <section className="welcome-row">
        <div><p className="eyebrow">订阅控制台</p><h1>一眼看清订阅状态</h1><p className="subtitle">只读取订阅响应中的用量信息，不会修改套餐或订阅内容。</p></div>
        <button className="primary-button refresh-all" onClick={refreshAll} disabled={busy || accounts.length === 0}>
          <span className={busy ? "spin" : "refresh-icon"}>↻</span> {busy ? "正在查询…" : "刷新全部"}
        </button>
      </section>

      <section className="stats-row" aria-label="概览">
        <div className="stat-card"><span>已管理订阅</span><strong>{totalSubscriptions.toString().padStart(2, "0")}</strong><small>保存在当前浏览器</small></div>
        <div className="stat-card accent"><span>已获取到期信息</span><strong>{withExpiry.toString().padStart(2, "0")}</strong><small>取决于服务端返回信息头</small></div>
        <div className="stat-card hint-card"><span className="shield-icon">◇</span><div><strong>你的数据留在本机</strong><small>密码/令牌使用本地保险库加密保存</small></div></div>
      </section>

      <section className="section-heading"><div><h2>我的订阅</h2><p>支持返回常见订阅用量信息头的 HTTPS 链接</p></div><span className="count-pill">{accounts.length} 条</span></section>
      <div className="adapter-notice"><span>!</span><p><strong>当前 MVP 不登录服务商面板，也不需要输入面板账号密码。</strong>仅查询订阅链接响应头中的用量信息；若用量只显示在登录面板，需基于服务商公开 API 文档另做适配器。</p></div>

      {accounts.length === 0 ? <section className="empty-state"><div className="empty-icon">＋</div><h3>还没有订阅</h3><p>添加一个私密订阅链接，或一次粘贴多条。</p></section> : <section className="subscription-list">
        {accounts.map((item) => {
          const snapshot = item.snapshot;
          const remaining = snapshot ? calculateRemaining(snapshot) : null;
          const percent = snapshot?.totalBytes && remaining !== null
            ? Math.max(0, Math.min(100, remaining / snapshot.totalBytes * 100)) : null;
          const usedBytes = snapshot && snapshot.uploadedBytes !== null && snapshot.downloadedBytes !== null
            ? snapshot.uploadedBytes + snapshot.downloadedBytes : null;
          const refreshing = refreshingIds.includes(item.id);
          return <article className="subscription-card" key={item.id}>
            <div className="card-header"><div className="account-icon">{item.name.slice(0, 1).toUpperCase()}</div><div className="account-title"><h3>{item.name}</h3><p><span className="url-dot" />订阅地址已加密保存</p></div><div className={`status-badge ${item.error ? "status-warning" : snapshot ? "status-ok" : "status-idle"}`}><i />{item.error ? "需检查" : snapshot ? "已查询" : "待查询"}</div></div>
            <div className="usage-block">
              <div className="usage-main"><span className="metric-label">剩余流量</span><strong>{formatBytes(remaining)}</strong><span className="usage-total">共 {formatBytes(snapshot?.totalBytes ?? null)}</span></div>
              <div className="usage-meter"><div className="meter-labels"><span>已用 {formatBytes(usedBytes)}</span><span>{percent === null ? "—" : `${percent.toFixed(0)}% 剩余`}</span></div><div className="meter-track"><div className="meter-fill" style={{ width: `${percent ?? 0}%` }} /></div></div>
            </div>
            <div className="card-details"><div><span>到期时间</span><strong>{expiryText(snapshot?.expiresAt)}</strong></div><div><span>上次检查</span><strong>{lastChecked(snapshot?.checkedAt)}</strong></div></div>
            {item.error && <p className="card-error" role="status">{item.error}</p>}
            <footer className="card-footer"><span>上传 {formatBytes(snapshot?.uploadedBytes ?? null)} <b>·</b> 下载 {formatBytes(snapshot?.downloadedBytes ?? null)}</span><div><button className="text-button" onClick={() => void removeOne(item.id)} disabled={busy}>移除</button><button className="card-refresh" onClick={() => void refreshOne(item.id)} disabled={busy}>{refreshing ? "查询中…" : "↻ 刷新"}</button></div></footer>
          </article>;
        })}
      </section>}

      <section className="add-grid">
        <form className="panel add-panel" onSubmit={addOne}>
          <div className="panel-heading"><div className="panel-icon">＋</div><div><h2>添加订阅</h2><p>单条添加，支持常见订阅响应头</p></div></div>
          <label>显示名称 <span>可选</span><input value={name} onChange={(event) => setName(event.target.value)} placeholder="例如：日常节点" /></label>
          <label>订阅 HTTPS 地址<input type="url" required value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com/subscribe?token=…" /></label>
          <button className="primary-button full-width" type="submit">加密保存订阅</button>
        </form>
        <form className="panel add-panel bulk-panel" onSubmit={addBulk}>
          <div className="panel-heading"><div className="panel-icon multi-icon">≡</div><div><h2>批量添加</h2><p>每行一个地址，可加名称</p></div></div>
          <label>订阅列表<textarea rows={5} value={bulkText} onChange={(event) => setBulkText(event.target.value)} placeholder={'家里 | https://example.com/sub?token=…\nhttps://another.example/sub?token=…'} /></label>
          <div className="bulk-help">格式：<code>名称 | https://订阅地址</code>，或每行只填地址</div>
          <button className="secondary-button full-width" type="submit">批量加密保存</button>
        </form>
      </section>

      {notice && <p className="notice" role="status">{notice}</p>}

      <section className="security-panel"><div className="security-title"><span className="shield-icon">◇</span><div><strong>隐私与兼容性</strong><p>目前仅用通用用量信息头，不登录服务商面板。</p></div></div><ul><li>不收集面板账号密码，也不把订阅令牌发送给第三方。</li><li>查询直接从浏览器请求你添加的 HTTPS 域名；跨域是否可读由服务商 CORS 决定。</li><li>仅识别 <code>subscription-userinfo</code>、<code>upload</code>、<code>download</code>、<code>total</code>、<code>expire</code> 等响应头。</li></ul></section>
      <footer className="page-footer"><span>SubWatch MVP · 本地优先</span><button className="text-button danger-text" onClick={() => void wipeVault()}>删除本机保险库</button></footer>
    </main>
  </div>;
}
