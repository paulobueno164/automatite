/**
 * SSRF Protection: blocks literal private IP ranges (RFC 1918),
 * link-local IPs (169.254.x.x), and localhost.
 */
export function isSafeUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;

    // new URL().hostname can return IPv6 with brackets: [::1]
    let hostname = parsed.hostname.toLowerCase();
    if (hostname.startsWith("[") && hostname.endsWith("]")) {
      hostname = hostname.slice(1, -1);
    }

    // Block localhost and common local patterns
    if (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "0.0.0.0" ||
      hostname === "::1" ||
      hostname.endsWith(".local")
    ) {
      return false;
    }

    // Block private IP ranges (RFC 1918) and link-local
    // 10.0.0.0/8, 127.0.0.0/8, 169.254.0.0/16, 172.16.0.0/12, 192.168.0.0/16
    // Shared Address Space (RFC 6598): 100.64.0.0/10
    // Only apply if hostname looks like an IPv4 (ends with a digit)
    const isIpv4 = /^\d+\.\d+\.\d+\.\d+$/.test(hostname);
    if (isIpv4) {
      const privateIpRegex =
        /^(10\.|127\.|169\.254\.|172\.(1[6-9]|2[0-9]|3[0-1])\.|192\.168\.|100\.(6[4-9]|[7-9][0-9]|1[0-1][0-9]|12[0-7])\.)/;
      if (privateIpRegex.test(hostname)) return false;
    }

    // Block IPv6 private and link-local ranges
    // fc00::/7 (Unique Local Address), fe80::/10 (Link-Local)
    // Only apply if hostname looks like an IPv6 (contains :)
    if (hostname.includes(":")) {
      if (hostname.startsWith("fc") || hostname.startsWith("fd") || hostname.startsWith("fe")) {
        return false;
      }
    }

    return true;
  } catch {
    return false;
  }
}
