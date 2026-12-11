import { buildUsageResponse } from "../../../lib/analytics";
import { loadDataset } from "../../../lib/dataset";
import { parseUsageQuery } from "../../../lib/filters";

export const runtime = "nodejs";

const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  try {
    const dataset = loadDataset();
    const parsed = parseUsageQuery(new URL(request.url).searchParams, dataset.metadata.services);
    if (!parsed.success) {
      return Response.json({ error: { code: "INVALID_QUERY", message: parsed.message } }, { status: 400, headers });
    }
    return Response.json(buildUsageResponse(dataset, parsed.filters), { headers });
  } catch (error) {
    console.error("Unable to serve usage data", error);
    return Response.json(
      { error: { code: "DATA_UNAVAILABLE", message: "Usage data is unavailable. Please retry." } },
      { status: 500, headers },
    );
  }
}
