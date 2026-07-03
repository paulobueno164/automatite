## 2025-05-14 - SSRF Protection in Automation Engine
**Vulnerability:** Server-Side Request Forgery (SSRF) in `http_request` and `analyze_image` actions.
**Learning:** These actions were fetching arbitrary URLs provided by users without validation, potentially allowing access to internal metadata services, private networks, or localhost.
**Prevention:** Use a central `isSafeUrl` utility to block private IP ranges (RFC 1918), link-local IPs, and localhost before any outbound server-side fetch.

## 2025-05-15 - Expanded SSRF Protection and IPv6 Support
**Vulnerability:** The previous `isSafeUrl` implementation missed Shared Address Space (RFC 6598) and lacked IPv6 range validation, allowing potential SSRF via bracketed IPv6 hostnames or mapped addresses.
**Learning:** `new URL().hostname` returns IPv6 addresses with brackets (e.g., `[fc00::1]`). Security checks must strip these brackets or account for them. Shared Address Space (`100.64.0.0/10`) is a valid internal/restricted range that must be blocked alongside RFC 1918.
**Prevention:** Always normalize hostnames by removing brackets before prefix checks for IPv6. Maintain a comprehensive list of restricted ranges including RFC 6598 and IPv4-mapped IPv6 addresses (`::ffff:0:0/96`).
