import { startOAuth } from "@/lib/auth/oauth/flow";

export async function GET(request: Request) {
  return startOAuth("microsoft", request);
}
