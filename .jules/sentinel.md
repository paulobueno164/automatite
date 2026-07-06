## 2025-05-14 - SSRF Protection in Automation Engine
**Vulnerability:** Server-Side Request Forgery (SSRF) in `http_request` and `analyze_image` actions.
**Learning:** These actions were fetching arbitrary URLs provided by users without validation, potentially allowing access to internal metadata services, private networks, or localhost.
**Prevention:** Use a central `isSafeUrl` utility to block private IP ranges (RFC 1918), link-local IPs, and localhost before any outbound server-side fetch.

## 2025-05-15 - Enhanced SSRF Protection for IPv6 and Local Ranges
**Vulnerability:** Incomplete SSRF protection in `isSafeUrl` missed various loopback and private IPv6 ranges.
**Learning:** `new URL().hostname` returns IPv6 addresses with brackets (e.g., `[fc00::1]`). Stripping these brackets is necessary for accurate prefix-based range checks. Standardizing on Vitest also required migrating older tests to ensure they are actually executed by the runner.
**Prevention:** Normalize hostnames by removing brackets and use comprehensive prefix checks for IPv6 private (fc00::/7) and link-local (fe80::/10) ranges.
