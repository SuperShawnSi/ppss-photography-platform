import { describe, expect, it } from "vitest";
import { extractUploadErrorMessage, parseJsonResponse } from "../../hooks/useUploadPhoto";

describe("parseJsonResponse", () => {
  it("returns null for empty response body", async () => {
    const response = new Response(null, { status: 500 });
    const parsed = await parseJsonResponse(response);
    expect(parsed).toBeNull();
  });

  it("returns null for invalid json body", async () => {
    const response = new Response("not-json", { status: 500 });
    const parsed = await parseJsonResponse(response);
    expect(parsed).toBeNull();
  });
});

describe("extractUploadErrorMessage", () => {
  it("uses payload error when present", async () => {
    const response = new Response(JSON.stringify({ error: "UPLOAD_DB_INSERT_FAILED" }), { status: 500 });
    const message = await extractUploadErrorMessage(response);
    expect(message).toBe("UPLOAD_DB_INSERT_FAILED");
  });

  it("falls back to status-based message when payload is missing", async () => {
    const response = new Response(null, { status: 500 });
    const message = await extractUploadErrorMessage(response);
    expect(message).toBe("UPLOAD_SERVER_ERROR");
  });
});
