"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  ArrowRightLeft,
  CalendarDays,
  CircleAlert,
  DollarSign,
  Filter,
  RotateCcw,
  TriangleAlert,
} from "lucide-react";
import type { UsageResponse } from "../lib/types";
import { currency, date, number, percent } from "../lib/formatting";
import { ServiceTable } from "./service-table";
import { UsageCharts } from "./usage-charts";

export function Dashboard() {
  const [service, setService] = useState<string | null>(null);
  const [data, setData] = useState<UsageResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const query = service ? `?${new URLSearchParams({ service })}` : "";
        const response = await fetch(`/api/usage${query}`, {
          signal: controller.signal,
        });
        const payload: UsageResponse | { error: { message: string } } =
          await response.json();
        if (!response.ok || "error" in payload) {
          throw new Error(
            "error" in payload
              ? payload.error.message
              : "Could not load usage data.",
          );
        }
        if (!controller.signal.aborted) setData(payload);
      } catch (failure) {
        if (!controller.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Could not load usage data.",
          );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [service, attempt]);

  const busy = loading || (data !== null && data.filters.service !== service);
  const summary = data?.summary;
  const issues = data?.dataQuality.selectionIssues ?? [];

  return (
    <main className="mx-auto max-w-[1320px] space-y-6 px-4 py-7 sm:px-8 sm:py-9">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-indigo-600 p-2.5 text-white">
            <Activity size={24} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">ServicePulse</h1>
            <p className="mt-0.5 text-sm text-slate-600">
              Service Operations Dashboard
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Traffic, reliability and cost across your services.
            </p>
          </div>
        </div>
        <div className="text-left sm:text-right">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600">
            <CalendarDays size={13} aria-hidden="true" /> Historical dataset
          </span>
          <p className="mt-2 text-xs text-slate-500">
            {data
              ? `${date(data.metadata.from)} – ${date(data.metadata.to)}`
              : "Loading dataset coverage…"}
          </p>
        </div>
      </header>

      <section
        aria-label="Service filters"
        className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4 sm:flex-row sm:items-end"
      >
        <div className="flex-1">
          <label
            htmlFor="service"
            className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-600"
          >
            <Filter size={14} aria-hidden="true" /> Service
          </label>
          <select
            id="service"
            value={service ?? ""}
            disabled={!data}
            onChange={(event) => setService(event.target.value || null)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm sm:max-w-xs"
          >
            <option value="">All services</option>
            {data?.metadata.services.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <p className="text-xs text-slate-500 sm:mr-auto sm:pb-3">
          {service
            ? `Filtered to ${service}`
            : data
              ? `${data.metadata.services.length} identifiers · ${data.metadata.dates.length} days available`
              : "Historical service usage"}
        </p>
        <button
          type="button"
          disabled={service === null}
          onClick={() => setService(null)}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-40"
        >
          <RotateCcw size={14} aria-hidden="true" /> Reset
        </button>
      </section>

      {error ? (
        <section
          role="alert"
          className="rounded-xl border border-red-200 bg-white p-8 text-center"
        >
          <CircleAlert className="mx-auto text-red-600" aria-hidden="true" />
          <h2 className="mt-3 font-semibold">Could not load service usage</h2>
          <p className="mt-2 text-sm text-slate-600">{error}</p>
          <button
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
            className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
          >
            Try again
          </button>
        </section>
      ) : busy ? (
        <section
          aria-busy="true"
          aria-label="Loading dashboard"
          className="space-y-5"
        >
          <p role="status" className="text-sm text-slate-500">
            Loading historical service usage…
          </p>
          <div className="grid gap-5 md:grid-cols-3">
            {[1, 2, 3].map((key) => (
              <div
                key={key}
                aria-hidden="true"
                className="h-36 rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="h-3 w-24 rounded bg-slate-100" />
                <div className="mt-5 h-8 w-36 rounded bg-slate-100" />
              </div>
            ))}
          </div>
          <div
            aria-hidden="true"
            className="h-72 rounded-xl border border-slate-200 bg-white"
          />
        </section>
      ) : !data || !summary || summary.observations === 0 ? (
        <section
          role="status"
          className="rounded-xl border border-slate-200 bg-white p-10 text-center"
        >
          <h2 className="font-semibold">No usable observations</h2>
          <p className="mt-2 text-sm text-slate-500">
            Choose another service or reset the filter to explore the dataset.
          </p>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-700">
              Usage overview
            </h2>
            <p role="status" className="text-xs text-slate-500">
              {service ?? "All services"} · {number(summary.observations)}{" "}
              usable observations
            </p>
          </div>
          <section
            aria-label="Key performance indicators"
            className="grid gap-5 md:grid-cols-3"
          >
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-sm text-slate-600">
                <h3>Total requests</h3>
                <ArrowRightLeft
                  size={18}
                  className="text-indigo-500"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-4 text-3xl font-semibold tracking-tight tabular-nums">
                {number(summary.totalRequests, true)}
              </p>
              <p className="mt-3 text-xs text-slate-500">
                {number(summary.totalRequests)} requests ·{" "}
                {summary.eligibleRecords.requests} eligible observations
              </p>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-sm text-slate-600">
                <h3>Overall error rate</h3>
                <TriangleAlert
                  size={18}
                  className="text-rose-500"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-4 text-3xl font-semibold tracking-tight tabular-nums">
                {percent(summary.errorRate)}
              </p>
              <p className="mt-3 text-xs text-slate-500">
                {number(summary.errorRateBasis.errors)} errors /{" "}
                {number(summary.errorRateBasis.requests)} paired requests
              </p>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-sm text-slate-600">
                <h3>Net reported cost</h3>
                <DollarSign
                  size={18}
                  className="text-indigo-500"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-4 text-3xl font-semibold tracking-tight tabular-nums">
                {currency(summary.netReportedCost)}
              </p>
              <p className="mt-3 text-xs text-slate-500">
                USD · {summary.eligibleRecords.cost} eligible observations
                {issues.some((issue) => issue.code === "negative-cost")
                  ? " · includes negative reported cost"
                  : ""}
              </p>
            </article>
          </section>
          {summary.calculationWarnings.map((warning) => (
            <p
              role="alert"
              key={warning}
              className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
            >
              {warning}
            </p>
          ))}
          <UsageCharts data={data.timeSeries} />
          <ServiceTable services={data.services} onSelect={setService} />
          <details className="rounded-xl border border-slate-200 bg-white p-5">
            <summary className="text-sm font-medium text-slate-700">
              Data notes · {issues.length} relevant notes /{" "}
              {data.dataQuality.datasetIssues.length} dataset-wide
            </summary>
            <p className="mt-3 text-xs text-slate-500">
              Raw data is preserved. Related row references can include another
              identifier for context.
            </p>
            <ul className="mt-4 space-y-4">
              {issues.map((issue, index) => (
                <li
                  key={`${issue.code}-${index}`}
                  className="border-l-2 border-amber-300 pl-3 text-xs"
                >
                  <p className="font-medium text-slate-700">{issue.message}</p>
                  <p className="mt-1 text-slate-500">
                    {issue.services.join(", ")}
                    {issue.dates.length
                      ? ` · ${issue.dates.length} date(s)`
                      : ""}
                    {issue.sourceRows.length
                      ? ` · source rows ${issue.sourceRows.join(", ")}`
                      : ""}
                  </p>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    {issue.handling}
                  </p>
                </li>
              ))}
            </ul>
            {issues.length === 0 && (
              <p className="mt-3 text-sm text-slate-500">
                No quality notes apply to this selection.
              </p>
            )}
          </details>
        </>
      )}
      <footer className="border-t border-slate-200 pt-5 text-xs text-slate-500">
        Historical daily aggregates · UTC dates · Missing information remains
        unavailable.
      </footer>
    </main>
  );
}
