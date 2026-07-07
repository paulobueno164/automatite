## 2025-05-14 - SSRF Protection in Automation Engine
**Vulnerability:** Server-Side Request Forgery (SSRF) in `http_request` and `analyze_image` actions.
**Learning:** These actions were fetching arbitrary URLs provided by users without validation, potentially allowing access to internal metadata services, private networks, or localhost.
**Prevention:** Use a central `isSafeUrl` utility to block private IP ranges (RFC 1918), link-local IPs, and localhost before any outbound server-side fetch.

## 2026-07-07 - Enhanced IPv6 SSRF Protection
**Vulnerability:** Incomplete SSRF protection for IPv6 addresses (ULA, Link-Local) and partial IPv4 loopback coverage.
**Learning:** Checking hostname string prefixes (e.g., `startsWith("fc")`) without verifying if the hostname is an IP literal leads to false positives on legitimate domain names (e.g., `fcc.gov`).
**Prevention:** Use the presence of brackets `[]` in `new URL().hostname` to identify IPv6 literals before applying range-based prefix blocks. Ensure Link-Local checks cover the full `fe80::/10` range (fe8, fe9, fea, feb).
