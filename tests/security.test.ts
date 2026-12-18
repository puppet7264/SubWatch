import { beforeEach, describe, expect, it } from "vitest";
import { createVault, saveVaultPayload, unlockVault, validateSubscriptionUrl, VAULT_STORAGE_KEY } from "../src/lib/security";

class MemoryStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null { return this.data.get(key) ?? null; }
  setItem(key: string, value: string): void { this.data.set(key, String(value)); }
  removeItem(key: string): void { this.data.delete(key); }
  clear(): void { this.data.clear(); }
}

beforeEach(() => {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: new MemoryStorage() });
});

describe("local vault and URL validation", () => {
  it("encrypts data at rest and unlocks only with the passphrase", async () => {
    const session = await createVault("correct horse battery staple");
    await saveVaultPayload(session, [{ url: "https://example.test/private?token=secret" }]);
    const stored = localStorage.getItem(VAULT_STORAGE_KEY)!;
    expect(stored).not.toContain("secret");
    expect((await unlockVault("correct horse battery staple")).payload).toEqual([
      { url: "https://example.test/private?token=secret" },
    ]);
    await expect(unlockVault("not the password")).rejects.toThrow(/密码不正确/);
  });

  it("requires a local vault passphrase of at least 12 characters", async () => {
    await expect(createVault("short")).rejects.toThrow(/至少 12 位/);
  });

  it("requires HTTPS and rejects embedded URL credentials", () => {
    expect(validateSubscriptionUrl("https://example.com/sub?token=abc").hostname).toBe("example.com");
    expect(() => validateSubscriptionUrl("http://example.com/sub")).toThrow(/HTTPS/);
    expect(() => validateSubscriptionUrl("https://user:pass@example.com/sub")).toThrow(/账号密码嵌入网址/);
  });
});
