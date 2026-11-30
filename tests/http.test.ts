import { describe, expect, it } from "vitest";
import { sameOrigin, trustedOrigin } from "@/lib/http";

const post = (origin?: string) =>
  new Request("https://app.botlane.io/api/auth/request", { method: "POST", headers: origin ? { origin } : {} });

describe("origin checks", () => {
  it("sameOrigin only allows the portal itself", () => {
    expect(sameOrigin(post("https://app.botlane.io"))).toBe(true);
    expect(sameOrigin(post("https://botlane.io"))).toBe(false);
    expect(sameOrigin(post())).toBe(false);
  });
  it("trustedOrigin also allows the botLane websites", () => {
    for (const o of ["https://app.botlane.io", "https://botlane.io", "https://www.botlane.io", "https://botlane.in", "https://www.botlane.in"])
      expect(trustedOrigin(post(o))).toBe(true);
  });
  it("trustedOrigin refuses everything else", () => {
    for (const o of ["https://evil.example", "http://botlane.io", "https://botlane.io.evil.example", "null"])
      expect(trustedOrigin(post(o))).toBe(false);
    expect(trustedOrigin(post())).toBe(false);
  });
});
