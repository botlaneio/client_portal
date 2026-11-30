import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const config: NextConfig = {
  poweredByHeader: false,
};

export default config;

// Lets `next dev` read the D1 binding and .dev.vars through getCloudflareContext, like the deployed Worker.
initOpenNextCloudflareForDev();
