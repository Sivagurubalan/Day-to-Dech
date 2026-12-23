import { isClerkConfigured } from "./clerk";
import { isCloudflareConfigured } from "./cloudflare";
import { isPineconeConfigured } from "./pinecone";
import { isPostHogConfigured } from "./posthog";
import { isSentryConfigured } from "./sentry";
import { isUpstashConfigured } from "./upstash";

export interface IntegrationsStatus {
  resend: boolean;
  clerk: boolean;
  cloudflare: boolean;
  posthog: boolean;
  sentry: boolean;
  upstash: boolean;
  pinecone: boolean;
}

export function getIntegrationsStatus(): IntegrationsStatus {
  return {
    resend: Boolean(process.env.RESEND_API_KEY?.trim()),
    clerk: isClerkConfigured(),
    cloudflare: isCloudflareConfigured(),
    posthog: isPostHogConfigured(),
    sentry: isSentryConfigured(),
    upstash: isUpstashConfigured(),
    pinecone: isPineconeConfigured(),
  };
}
