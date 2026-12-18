import type { SubscriptionAdapter } from "../types";
import { parseUsageHeaders } from "../lib/usage";
import { validateSubscriptionUrl } from "../lib/security";

export const genericHeadersAdapter: SubscriptionAdapter = {
  id: "generic-usage-headers",
  label: "通用订阅信息头",
  supports: (url) => url.protocol === "https:",
  async query(input, signal) {
    const url = validateSubscriptionUrl(input.href);
    const response = await fetch(url, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal,
    });
    if (!response.ok) throw new Error(`服务返回 HTTP ${response.status}。`);
    // Stop the body stream immediately: it may contain the actual proxy subscription.
    if (response.body) void response.body.cancel().catch(() => undefined);
    return parseUsageHeaders(response.headers);
  },
};
