import { describe, expect, it } from "vitest";
import { ensureAuthenticated } from "../../lib/auth/session";

describe("ensureAuthenticated", () => {
  it("throws when session is missing", () => {
    expect(() => ensureAuthenticated(null)).toThrowError("UNAUTHORIZED");
  });

  it("returns session when present", () => {
    const session = { user: { id: "user-1" } };
    expect(ensureAuthenticated(session)).toEqual(session);
  });
});
