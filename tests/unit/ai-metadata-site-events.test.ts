import { describe, expect, it } from "vitest";
import { ALLOWED_SITE_EVENT_TYPES, isAllowedSiteEventType } from "../../lib/site-events";

describe("AI metadata site events", () => {
  it("allows AI metadata assistant telemetry event types", () => {
    const expectedEventTypes = [
      "ai_metadata_suggestion_requested",
      "ai_metadata_suggestion_succeeded",
      "ai_metadata_suggestion_failed",
      "ai_metadata_field_applied",
      "ai_metadata_upload_completed",
    ] as const;

    expect(ALLOWED_SITE_EVENT_TYPES).toEqual(expect.arrayContaining(expectedEventTypes));
    expectedEventTypes.forEach((eventType) => {
      expect(isAllowedSiteEventType(eventType)).toBe(true);
    });
  });
});
