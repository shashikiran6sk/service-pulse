import type { ServiceSummary } from "../lib/types";
import { currency, number, percent } from "../lib/formatting";

export function ServiceTable({
  services,
  onSelect,
}: {
  services: ServiceSummary[];
  onSelect: (service: string) => void;
}) {
  return (
    <section
      className="overflow-hidden rounded-xl border border-slate-200 bg-white"
      aria-labelledby="service-heading"
    >
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 id="service-heading" className="font-semibold">
          Service performance
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Highest weighted error rate first. Select a service to investigate.
        </p>
      </div>
      <div
        className="overflow-x-auto"
        role="region"
        aria-label="Service performance table; scroll horizontally on small screens"
        tabIndex={0}
      >
        <table className="w-full min-w-[800px] text-left text-sm tabular-nums">
          <caption className="sr-only">
            Requests, errors, weighted error rate, maximum reported p95 and net
            cost by service.
          </caption>
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              {[
                "Service / region",
                "Requests",
                "Errors",
                "Error rate",
                "Max reported p95",
                "Net cost",
                "Observations",
              ].map((label, index) => (
                <th
                  key={label}
                  scope="col"
                  className={`px-5 py-3 font-medium ${index ? "text-right" : ""}`}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {services.map((service) => (
              <tr key={service.service} className="hover:bg-slate-50">
                <th scope="row" className="px-5 py-4 font-medium">
                  <button
                    type="button"
                    onClick={() => onSelect(service.service)}
                    className="rounded text-indigo-700 underline-offset-4 hover:underline"
                  >
                    {service.service}
                  </button>
                  <span className="mt-1 block text-xs font-normal text-slate-500">
                    {service.regions.join(", ")}
                  </span>
                </th>
                <td className="px-5 py-4 text-right">
                  {number(service.totalRequests)}
                </td>
                <td className="px-5 py-4 text-right">
                  {number(service.totalErrors)}
                </td>
                <td className="px-5 py-4 text-right font-medium">
                  {percent(service.errorRate)}
                </td>
                <td
                  className="px-5 py-4 text-right"
                  title={`${service.eligibleRecords.latency} of ${service.observations} observations include latency`}
                >
                  {service.maxReportedP95 === null
                    ? "Unavailable"
                    : `${number(service.maxReportedP95)} ms`}
                </td>
                <td className="px-5 py-4 text-right">
                  {currency(service.netReportedCost)}
                </td>
                <td className="px-5 py-4 text-right text-slate-500">
                  {number(service.observations)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
        Reported p95 values do not reconstruct an overall percentile. Net cost
        retains negative reported amounts.
      </p>
    </section>
  );
}
