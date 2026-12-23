/**
 * Cloudflare edge proxy & DNS/CDN helper.
 *
 * Extracts trusted request metadata when Day-to-Dech sits behind Cloudflare DNS/Proxy
 * without trusting spoofed headers unless CLOUDFLARE_PROXY_ENABLED=true.
 */

export interface CloudflareRequestMeta {
  proxied: boolean;
  clientIp: string;
  rayId?: string;
  country?: string;
}

export function isCloudflareConfigured(): boolean {
  return Boolean(
    process.env.CLOUDFLARE_PROXY_ENABLED === "true" ||
      process.env.CLOUDFLARE_ZONE_ID?.trim(),
  );
}

export function getCloudflareRequestMeta(req: {
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
}): CloudflareRequestMeta {
  const trustProxy = process.env.CLOUDFLARE_PROXY_ENABLED === "true";
  const ray = typeof req.headers["cf-ray"] === "string" ? req.headers["cf-ray"] : undefined;
  const country =
    typeof req.headers["cf-ipcountry"] === "string" ? req.headers["cf-ipcountry"] : undefined;
  const cfIp =
    trustProxy && typeof req.headers["cf-connecting-ip"] === "string"
      ? req.headers["cf-connecting-ip"].trim()
      : undefined;

  return {
    proxied: Boolean(ray),
    clientIp: cfIp || req.ip || "unknown",
    rayId: ray,
    country,
  };
}
