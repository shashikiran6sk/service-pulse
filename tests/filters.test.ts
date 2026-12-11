import { describe, expect, it } from "vitest";
import { parseUsageQuery } from "../lib/filters";

const services = ["auth-api", "payments-api", "Payments-API"];

describe("service query validation", () => {
  it("defaults to all services", () => {
    expect(parseUsageQuery(new URLSearchParams(), services)).toEqual({ success: true, filters: { service: null } });
  });

  it.each(services)("accepts the exact identifier %s", (service) => {
    expect(parseUsageQuery(new URLSearchParams({ service }), services)).toEqual({ success: true, filters: { service } });
  });

  it.each(["service=unknown", "service=AUTH-API", "service=", "service=auth-api&service=payments-api", "from=2026-10-01", "search=auth"])("rejects malformed or unsupported query %s", (query) => {
    expect(parseUsageQuery(new URLSearchParams(query), services).success).toBe(false);
  });
});
