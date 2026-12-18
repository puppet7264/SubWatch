export type UsageSnapshot = {
  uploadedBytes: number | null;
  downloadedBytes: number | null;
  totalBytes: number | null;
  expiresAt: number | null;
  checkedAt: number;
};

export type ManagedSubscription = {
  id: string;
  name: string;
  url: string;
  snapshot?: UsageSnapshot;
  error?: string;
};

export type SubscriptionAdapter = {
  id: string;
  label: string;
  supports: (url: URL) => boolean;
  query: (url: URL, signal?: AbortSignal) => Promise<UsageSnapshot>;
};
