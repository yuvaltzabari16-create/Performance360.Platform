import { afterEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ adminClient: () => (process.env.NO_ADMIN ? null : { rpc }) }));
const { loginAllowed, recordLogin } = await import("./login-throttle");

afterEach(() => { rpc.mockReset(); delete process.env.NO_ADMIN; });

describe("database sign-in limit", () => {
  it("blocks when the database says so", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    expect(await loginAllowed("a@b.co", "1.2.3.4")).toBe(false);
    expect(rpc).toHaveBeenCalledWith("login_allowed", { p_email: "a@b.co", p_ip: "1.2.3.4" });
  });
  it("lets people sign in if the function is not there yet (migration not applied)", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "Could not find the function public.login_allowed" } });
    expect(await loginAllowed("a@b.co", "1.2.3.4")).toBe(true);
  });
  it("does nothing without the server key", async () => {
    process.env.NO_ADMIN = "1";
    expect(await loginAllowed("a@b.co", "1.2.3.4")).toBe(true);
    await recordLogin("a@b.co", "1.2.3.4", false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("records failures and clears on success", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await recordLogin("a@b.co", "1.2.3.4", false);
    await recordLogin("a@b.co", "1.2.3.4", true);
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(["login_failed", "login_succeeded"]);
  });
});
