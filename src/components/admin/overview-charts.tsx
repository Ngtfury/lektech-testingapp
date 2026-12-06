"use client";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

const SAMPLE_TIMELINE = [
  { time: "00m", active: 12, submissions: 0, violations: 0 },
  { time: "10m", active: 45, submissions: 4, violations: 1 },
  { time: "20m", active: 48, submissions: 18, violations: 2 },
  { time: "30m", active: 47, submissions: 39, violations: 1 },
  { time: "40m", active: 44, submissions: 68, violations: 3 },
  { time: "50m", active: 38, submissions: 94, violations: 1 },
  { time: "60m", active: 15, submissions: 122, violations: 0 },
];

export function OverviewCharts() {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={SAMPLE_TIMELINE}>
          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
          <XAxis dataKey="time" stroke="#71717a" fontSize={12} />
          <YAxis stroke="#71717a" fontSize={12} />
          <Tooltip
            contentStyle={{
              backgroundColor: "#111114",
              borderColor: "#27272a",
              borderRadius: "6px",
              fontSize: "12px",
            }}
          />
          <Area
            type="monotone"
            dataKey="submissions"
            stroke="#6366f1"
            fill="#6366f1"
            fillOpacity={0.18}
            name="Submissions"
          />
          <Area
            type="monotone"
            dataKey="active"
            stroke="#10b981"
            fill="#10b981"
            fillOpacity={0.12}
            name="Active Students"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
