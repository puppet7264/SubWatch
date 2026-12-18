import type { SubscriptionAdapter } from "../types";
import { genericHeadersAdapter } from "./generic-headers";

const adapters: SubscriptionAdapter[] = [genericHeadersAdapter];

/** Register locally bundled adapters. Never load executable adapters from remote URLs. */
export function registerAdapter(adapter: SubscriptionAdapter): void {
  if (adapters.some((item) => item.id === adapter.id)) throw new Error(`Adapter already registered: ${adapter.id}`);
  adapters.unshift(adapter);
}

export function findAdapter(url: URL): SubscriptionAdapter | undefined {
  return adapters.find((adapter) => adapter.supports(url));
}
