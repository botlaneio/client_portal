import { describe, expect, it } from "vitest";
import { loginPath, siteAuthUrl } from "@/lib/auth/site";

describe("forwarding to the website's sign-in pages", () => {
  it("goes to botlane.io/login by default", () => {
    expect(siteAuthUrl(undefined, "login", {})).toBe("https://botlane.io/login");
    expect(siteAuthUrl("https://botlane.in/", "signup", {})).toBe("https://botlane.in/signup");
  });
  it("keeps the messages and the return path", () => {
    expect(siteAuthUrl("https://botlane.io", "login", { sent: "1" })).toBe("https://botlane.io/login?sent=1");
    expect(siteAuthUrl("https://botlane.io", "login", { error: "not_invited", next: "/reports" })).toBe(
      "https://botlane.io/login?error=not_invited&next=%2Freports",
    );
  });
  it("drops unknown keys, odd values and unsafe return paths", () => {
    expect(siteAuthUrl("https://botlane.io", "login", { foo: "1", error: "<script>", next: "//evil.example" })).toBe(
      "https://botlane.io/login",
    );
    expect(siteAuthUrl("https://botlane.io", "login", { next: "https://evil.example/" })).toBe("https://botlane.io/login");
  });
  it("loginPath carries the page someone asked for", () => {
    expect(loginPath("/")).toBe("/login");
    expect(loginPath("/automations")).toBe("/login?next=%2Fautomations");
    expect(loginPath("//evil.example")).toBe("/login");
  });
});
