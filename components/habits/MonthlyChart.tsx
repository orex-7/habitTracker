'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MonthlyPoint } from '@/lib/stats';

interface MonthlyChartProps {
  monthly: MonthlyPoint[];
  color: string;
}

export function MonthlyChart({ monthly, color }: MonthlyChartProps) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={monthly} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="month" tick={{ fontSize: 11 }} />
          <YAxis unit="%" domain={[0, 100]} tick={{ fontSize: 11 }} />
          <Tooltip
            cursor={{ fill: 'rgba(255, 255, 255, 0.06)' }}
            contentStyle={{
              backgroundColor: '#161618',
              border: '1px solid #333338',
              borderRadius: 6,
              color: '#ededf0',
            }}
            labelStyle={{ color: '#b4b4bd' }}
            formatter={(v: number) => [`${v}%`, 'Conclusão']}
            labelFormatter={(l) => `Mês: ${l}`}
          />
          <Bar dataKey="rate" fill={color} radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
