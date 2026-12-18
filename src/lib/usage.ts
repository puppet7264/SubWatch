import type { UsageSnapshot } from "../types";

function parseNumeric(value: string | null | undefined): number | null {
  if (value == null || !/^\d+(?:\.\d+)?$/.test(value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function parseExpiry(value: string | null | undefined): number | null {
  if (!value || value.trim() === "0") return null;
  const numeric = parseNumeric(value);
  if (numeric !== null) {
    const milliseconds = numeric > 1_000_000_000_000 ? numeric : numeric * 1000;
    return Number.isFinite(milliseconds) ? milliseconds : null;
  }
  const date = Date.parse(value);
  return Number.isFinite(date) ? date : null;
}

export function parseUsageHeaders(headers: Headers, checkedAt = Date.now()): UsageSnapshot {
  const info = new Map<string, string>();
  const combined = headers.get("subscription-userinfo") ?? headers.get("subscription-info") ?? "";
  for (const match of combined.matchAll(/(?:^|[;,\s])([a-z][a-z0-9_-]*)\s*=\s*([^;,\s]+)/gi)) {
    info.set(match[1].toLowerCase(), match[2]);
  }

  const getValue = (key: string): string | null => {
    const direct = headers.get(key) ?? headers.get(`x-${key}`);
    return direct ?? info.get(key) ?? null;
  };

  return {
    uploadedBytes: parseNumeric(getValue("upload")),
    downloadedBytes: parseNumeric(getValue("download")),
    totalBytes: parseNumeric(getValue("total")),
    expiresAt: parseExpiry(getValue("expire")),
    checkedAt,
  };
}

export function calculateRemaining(snapshot: UsageSnapshot): number | null {
  if (snapshot.totalBytes === null || snapshot.uploadedBytes === null || snapshot.downloadedBytes === null) return null;
  return Math.max(0, snapshot.totalBytes - snapshot.uploadedBytes - snapshot.downloadedBytes);
}

export function formatBytes(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "未知";
  if (value === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const number = value / 1024 ** index;
  return `${number >= 100 ? number.toFixed(0) : number >= 10 ? number.toFixed(1) : number.toFixed(2)} ${units[index]}`;
}
