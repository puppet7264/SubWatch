import { describe, expect, it } from "vitest";
import { calculateRemaining, parseUsageHeaders } from "../src/lib/usage";
import type { UsageSnapshot } from "../src/types";

describe("subscription usage headers", () => {
  it("parses subscription-userinfo and calculates remaining bytes", () => {
    const headers = new Headers({
      "subscription-userinfo": "upload=1048576; download=3145728; total=10485760; expire=1893456000",
    });
    const snapshot = parseUsageHeaders(headers, 1234);
    expect(snapshot).toEqual({
      uploadedBytes: 1048576,
      downloadedBytes: 3145728,
      totalBytes: 10485760,
      expiresAt: 1893456000000,
      checkedAt: 1234,
    });
    expect(calculateRemaining(snapshot)).toBe(6291456);
  });

  it("accepts separate fields and does not report negative remaining traffic", () => {
    const snapshot = parseUsageHeaders(new Headers({
      upload: "90", download: "30", total: "100", expire: "0",
    }));
    expect(calculateRemaining(snapshot)).toBe(0);
    expect(snapshot.expiresAt).toBeNull();
  });

  it("ignores malformed and absent header values", () => {
    const snapshot = parseUsageHeaders(new Headers({ "subscription-userinfo": "upload=NaN;total=-1;expire=nope" }));
    expect(snapshot.uploadedBytes).toBeNull();
    expect(snapshot.totalBytes).toBeNull();
    expect(snapshot.expiresAt).toBeNull();
  });

  it("returns unknown remaining when required counters are missing", () => {
    const partial: UsageSnapshot = { uploadedBytes: 10, downloadedBytes: null, totalBytes: 100, expiresAt: null, checkedAt: 1 };
    expect(calculateRemaining(partial)).toBeNull();
  });
});
