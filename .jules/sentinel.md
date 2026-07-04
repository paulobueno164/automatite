## 2025-05-14 - SSRF Protection in Automation Engine
**Vulnerability:** Server-Side Request Forgery (SSRF) in `http_request` and `analyze_image` actions.
**Learning:** These actions were fetching arbitrary URLs provided by users without validation, potentially allowing access to internal metadata services, private networks, or localhost.
**Prevention:** Use a central `isSafeUrl` utility to block private IP ranges (RFC 1918), link-local IPs, and localhost before any outbound server-side fetch.

## 2025-05-15 - Enhanced SSRF Protection for IPv6 and CGNAT
**Vulnerability:** SSRF bypasses via IPv6 brackets and missing Carrier-Grade NAT (RFC 6598) or IPv6 internal ranges.
**Learning:** `new URL().hostname` includes square brackets for IPv6 addresses (e.g., `[::1]`). If the security utility doesn't strip these, exact string matches for `::1` or `127.0.0.1` might fail. Additionally, ranges like `100.64.0.0/10` and `fc00::/7` are often overlooked.
**Prevention:** Always normalize hostnames by stripping IPv6 brackets and perform exhaustive checks against all reserved internal IP ranges (v4 and v6).
