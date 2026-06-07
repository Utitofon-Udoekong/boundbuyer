export type T3Mode = "sandbox" | "live";

export function getT3Mode(): T3Mode {
  const mode = process.env.T3_MODE?.trim().toLowerCase();
  return mode === "live" ? "live" : "sandbox";
}

export function isLiveMode(): boolean {
  return getT3Mode() === "live";
}

export function isSandboxMode(): boolean {
  return !isLiveMode();
}

export function modeBanner(): string {
  return isLiveMode()
    ? "LIVE — Terminal 3 + Hedera integration enabled"
    : "SANDBOX — using local fallbacks (set T3_MODE=live for production path)";
}
