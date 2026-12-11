import { z } from "zod";
import type { AppliedFilters } from "./types";

const querySchema = z.strictObject({ service: z.string().min(1).max(100).optional() });

export function parseUsageQuery(
  params: URLSearchParams,
  services: string[],
): { success: true; filters: AppliedFilters } | { success: false; message: string } {
  for (const key of params.keys()) {
    if (params.getAll(key).length > 1) return { success: false, message: `Parameter '${key}' must appear only once.` };
  }
  const parsed = querySchema.safeParse(Object.fromEntries(params));
  if (!parsed.success) return { success: false, message: "Only an optional, nonempty 'service' parameter is supported." };
  const service = parsed.data.service ?? null;
  if (service !== null && !services.includes(service)) {
    return { success: false, message: "Unknown service identifier. Use an exact identifier from metadata.services." };
  }
  return { success: true, filters: { service } };
}
