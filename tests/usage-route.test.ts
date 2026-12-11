import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../app/api/usage/route";
import { loadDataset } from "../lib/dataset";
import { validateDataset } from "../lib/validation";

vi.mock("../lib/dataset", () => ({ loadDataset: vi.fn() }));

const observation = { date: "2026-10-01", service: "auth-api", region: "ap-south-1", requests: 100, errors: 1, p95_ms: 80, cost_usd: 1 };

beforeEach(() => {
  vi.mocked(loadDataset).mockReset().mockReturnValue(validateDataset([observation]));
});
afterEach(() => vi.restoreAllMocks());

describe("GET /api/usage", () => {
  it("serves typed metrics from the loader with no-store caching", async () => {
    const response = await GET(new Request("http://localhost/api/usage"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ filters: { service: null }, summary: { totalRequests: 100, totalErrors: 1, errorRate: 1, netReportedCost: 1 } });
  });

  it("applies a valid service query", async () => {
    const response = await GET(new Request("http://localhost/api/usage?service=auth-api"));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ filters: { service: "auth-api" } });
  });

  it.each(["service=unknown", "service=", "service=auth-api&service=auth-api", "unsupported=true"])("returns a structured 400 for %s", async (query) => {
    const response = await GET(new Request(`http://localhost/api/usage?${query}`));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "INVALID_QUERY" } });
  });

  it("returns 200 for a known service with no usable observations", async () => {
    vi.mocked(loadDataset).mockReturnValue(validateDataset([observation, { ...observation, requests: 101 }]));
    const response = await GET(new Request("http://localhost/api/usage?service=auth-api"));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ summary: { observations: 0, totalRequests: null, errorRate: null }, timeSeries: [], services: [] });
  });

  it("returns a retryable 500 without exposing internal errors", async () => {
    vi.mocked(loadDataset).mockImplementation(() => { throw new Error("private dataset path and internal details"); });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await GET(new Request("http://localhost/api/usage"));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: { code: "DATA_UNAVAILABLE", message: "Usage data is unavailable. Please retry." } });
  });
});
