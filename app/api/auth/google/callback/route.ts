import { finishOAuth } from "@/lib/auth/oauth/flow";

export async function GET(request: Request) {
  return finishOAuth("google", request);
}
