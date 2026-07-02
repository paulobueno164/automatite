## 2025-05-14 - SSRF Protection in Automation Engine
**Vulnerability:** Server-Side Request Forgery (SSRF) in `http_request` and `analyze_image` actions.
**Learning:** These actions were fetching arbitrary URLs provided by users without validation, potentially allowing access to internal metadata services, private networks, or localhost.
**Prevention:** Use a central `isSafeUrl` utility to block private IP ranges (RFC 1918), link-local IPs, and localhost before any outbound server-side fetch.

## 2025-07-02 - IPv6 Brackets in SSRF Protection
**Vulnerability:** Incomplete SSRF protection for IPv6 local ranges.
**Learning:** `new URL().hostname` returns IPv6 addresses enclosed in brackets (e.g., `[fc00::1]`). Standard string prefix checks like `.startsWith("fc")` fail on these values.
**Prevention:** Ensure IPv6 security checks in `isSafeUrl` account for leading brackets (e.g., `.startsWith("[fc")`) or normalize the hostname by removing brackets before validation.
