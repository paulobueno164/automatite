## 2025-05-14 - SSRF Protection in Automation Engine
**Vulnerability:** Server-Side Request Forgery (SSRF) in `http_request` and `analyze_image` actions.
**Learning:** These actions were fetching arbitrary URLs provided by users without validation, potentially allowing access to internal metadata services, private networks, or localhost.
**Prevention:** Use a central `isSafeUrl` utility to block private IP ranges (RFC 1918), link-local IPs, and localhost before any outbound server-side fetch.

## 2025-05-14 - SSRF Logic Error in IPv6 Range Checking
**Vulnerability:** Potential false positives in SSRF protection blocking legitimate public domains (e.g., facebook.com) when implementing IPv6 range checks.
**Learning:** Checking hostnames for prefixes like `fc`, `fd`, or `fe` after stripping brackets from `new URL().hostname` is insufficient, as many public domains share these prefixes. Brackets are only present for numeric IPv6 literals in the URL object.
**Prevention:** Always verify that a hostname is a numeric IP (IPv4 or IPv6) before applying range-based blocks. For IPv6, the presence of a colon `:` in the hostname (after bracket removal) is a reliable indicator in the context of the URL API.
