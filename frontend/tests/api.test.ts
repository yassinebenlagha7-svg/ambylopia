import { describe, expect, it } from "vitest";
import { games, api, setCsrf } from "../src/api";
import { vi, afterEach } from "vitest";
afterEach(() => vi.unstubAllGlobals());
describe("API privacy and integrity", () => {
  it("has three distinct playable games", () => {
    expect(new Set(games.map((g) => g.id)).size).toBe(3);
  });
  it("passes csrf and same-origin credentials", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, status: 204 });
    vi.stubGlobal("fetch", fetcher);
    setCsrf("test-csrf");
    await api("/auth/logout", "POST");
    expect(fetcher).toHaveBeenCalledWith(
      "/api/auth/logout",
      expect.objectContaining({
        credentials: "same-origin",
        headers: expect.objectContaining({ "X-CSRF-Token": "test-csrf" }),
      }),
    );
  });
  it("surfaces server failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({ detail: "Consent revoked" }),
      }),
    );
    await expect(api("/sessions/test/finish", "POST", {})).rejects.toThrow(
      "Consent revoked",
    );
  });
  it("does not render validation object details as text", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 422,
        json: async () => ({ detail: [{ msg: "invalid" }] }),
      }),
    );
    await expect(api("/profiles", "POST", {})).rejects.toThrow(
      "Request failed (422)",
    );
  });
});
