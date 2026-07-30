'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const AXIS_PROPS = {
  stroke: 'hsl(var(--muted-foreground))',
  fontSize: 11,
  tickLine: false,
  axisLine: false,
} as const;

const TOOLTIP_STYLE = {
  backgroundColor: 'hsl(var(--popover))',
  border: '1px solid hsl(var(--border))',
  borderRadius: 8,
  fontSize: 12,
  color: 'hsl(var(--popover-foreground))',
} as const;

function shortDate(value: string): string {
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function ActivityChart({
  data,
}: {
  data: Array<{ date: string; created: number; completed: number }>;
}) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}>
        <defs>
          <linearGradient id="completedGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#818cf8" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#818cf8" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="createdGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#34d399" stopOpacity={0.25} />
            <stop offset="100%" stopColor="#34d399" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} {...AXIS_PROPS} />
        <YAxis allowDecimals={false} {...AXIS_PROPS} />
        <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={shortDate} />
        <Area type="monotone" dataKey="created" stroke="#34d399" fill="url(#createdGradient)" strokeWidth={2} name="Created" />
        <Area type="monotone" dataKey="completed" stroke="#818cf8" fill="url(#completedGradient)" strokeWidth={2} name="Completed" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function BurndownChart({ data }: { data: Array<{ date: string; remaining: number }> }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={data} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} {...AXIS_PROPS} />
        <YAxis allowDecimals={false} {...AXIS_PROPS} />
        <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={shortDate} />
        <Line type="monotone" dataKey="remaining" stroke="#f59e0b" strokeWidth={2} dot={false} name="Open tasks" />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function VelocityChart({ data }: { data: Array<{ week: string; completed: number }> }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey="week" tickFormatter={shortDate} {...AXIS_PROPS} />
        <YAxis allowDecimals={false} {...AXIS_PROPS} />
        <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={shortDate} />
        <Bar dataKey="completed" radius={[4, 4, 0, 0]} name="Completed">
          {data.map((entry) => (
            <Cell key={entry.week} fill="#818cf8" />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SignupsChart({ data }: { data: Array<{ date: string; count: number }> }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} {...AXIS_PROPS} />
        <YAxis allowDecimals={false} {...AXIS_PROPS} />
        <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={shortDate} />
        <Bar dataKey="count" radius={[4, 4, 0, 0]} fill="#34d399" name="Signups" />
      </BarChart>
    </ResponsiveContainer>
  );
}
