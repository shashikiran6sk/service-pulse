"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailyMetrics } from "../lib/types";
import { date, number, percent } from "../lib/formatting";

const axis = {
  tickLine: false,
  axisLine: false,
  tick: { fontSize: 11, fill: "#64748b" },
};
const tooltipStyle = {
  border: "1px solid #e2e8f0",
  borderRadius: 8,
  fontSize: 12,
};

export function UsageCharts({ data }: { data: DailyMetrics[] }) {
  return (
    <section
      aria-label="Daily usage trends"
      className="grid min-w-0 gap-5 lg:grid-cols-2"
    >
      <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Daily request volume</h2>
        <p className="mt-1 text-xs text-slate-500">
          Eligible requests across the selected services
        </p>
        <div
          className="mt-6 h-60 w-full min-w-0"
          aria-label="Daily requests chart; exact values are available using the chart keyboard controls."
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart
              data={data}
              accessibilityLayer
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#e2e8f0"
              />
              <XAxis
                dataKey="date"
                {...axis}
                tickFormatter={(value) => date(value, true)}
                minTickGap={35}
                dy={8}
              />
              <YAxis
                {...axis}
                tickFormatter={(value) => number(value, true)}
                width={50}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(value) => date(String(value))}
                formatter={(value) => [
                  typeof value === "number" ? number(value) : "Unavailable",
                  "Requests",
                ]}
              />
              <Area
                type="linear"
                dataKey="totalRequests"
                name="Requests"
                stroke="#4f46e5"
                fill="#e0e7ff"
                strokeWidth={2}
                dot={{ r: 2, fill: "#4f46e5" }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </article>
      <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Daily error rate</h2>
        <p className="mt-1 text-xs text-slate-500">
          Weighted by corresponding eligible request volume
        </p>
        <div
          className="mt-6 h-60 w-full min-w-0"
          aria-label="Daily weighted error rate chart, in percent."
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <LineChart
              data={data}
              accessibilityLayer
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#e2e8f0"
              />
              <XAxis
                dataKey="date"
                {...axis}
                tickFormatter={(value) => date(value, true)}
                minTickGap={35}
                dy={8}
              />
              <YAxis
                {...axis}
                tickFormatter={(value) => `${value}%`}
                width={50}
                domain={[0, "auto"]}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(value) => date(String(value))}
                formatter={(value) => [
                  typeof value === "number" ? percent(value) : "Unavailable",
                  "Error rate",
                ]}
              />
              <Line
                type="linear"
                dataKey="errorRate"
                name="Error rate"
                stroke="#e05b70"
                strokeWidth={2}
                dot={{ r: 2, fill: "#e05b70" }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </article>
      <p className="text-xs text-slate-500 lg:col-span-2">
        Daily observations are historical. Missing values are gaps, not zero
        usage.
      </p>
    </section>
  );
}
