// OpenNext config for Cloudflare Workers (https://opennext.js.org/cloudflare).
// Every portal page is per-user and rendered on request, so no incremental cache is configured.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig({});
