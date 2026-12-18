export const VAULT_STORAGE_KEY = "subwatch.vault.v1";
const PBKDF2_ITERATIONS = 600_000;

type VaultEnvelope = {
  version: 1;
  salt: string;
  iv: string;
  ciphertext: string;
};

export type VaultSession = { key: CryptoKey; salt: Uint8Array };

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(new TextEncoder().encode(passphrase)),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: toArrayBuffer(salt), iterations: PBKDF2_ITERATIONS },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function readEnvelope(): VaultEnvelope | null {
  const raw = localStorage.getItem(VAULT_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as VaultEnvelope;
    if (parsed.version !== 1 || !parsed.salt || !parsed.iv || !parsed.ciphertext) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function encryptPayload(key: CryptoKey, payload: unknown, salt: Uint8Array): Promise<void> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv: toArrayBuffer(iv) }, key, toArrayBuffer(plaintext));
  const envelope: VaultEnvelope = {
    version: 1,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(ciphertext)),
  };
  localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(envelope));
}

export function hasVault(): boolean {
  return localStorage.getItem(VAULT_STORAGE_KEY) !== null;
}

export async function createVault(passphrase: string): Promise<VaultSession> {
  if (passphrase.length < 12) throw new Error("请使用至少 12 位的本地保险库密码。");
  if (hasVault()) throw new Error("本地保险库已存在，请解锁。");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(passphrase, salt);
  await encryptPayload(key, [], salt);
  return { key, salt };
}

export async function unlockVault(passphrase: string): Promise<{ session: VaultSession; payload: unknown }> {
  const envelope = readEnvelope();
  if (!envelope) throw new Error("保险库数据损坏或无法读取。");
  const salt = fromBase64(envelope.salt);
  const key = await deriveKey(passphrase, salt);
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: toArrayBuffer(fromBase64(envelope.iv)) },
      key,
      toArrayBuffer(fromBase64(envelope.ciphertext)),
    );
    return { session: { key, salt }, payload: JSON.parse(new TextDecoder().decode(plaintext)) as unknown };
  } catch {
    throw new Error("密码不正确，或保险库数据无法解密。");
  }
}

export async function saveVaultPayload(session: VaultSession, payload: unknown): Promise<void> {
  await encryptPayload(session.key, payload, session.salt);
}

export async function deleteVault(): Promise<void> {
  localStorage.removeItem(VAULT_STORAGE_KEY);
}

export function validateSubscriptionUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error("请输入完整的订阅 HTTPS 地址。");
  }
  if (url.protocol !== "https:") throw new Error("为保护订阅令牌，仅允许 HTTPS 地址。");
  if (url.username || url.password) throw new Error("请勿把账号密码嵌入网址；此版本不支持面板账号密码登录。");
  if (!url.hostname || url.hostname === "localhost") throw new Error("订阅地址无效。");
  return url;
}
