'use client'

import {Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts'

export function MetricChart({rows, locale}: {rows: {name: string; count: number}[]; locale: string}) {
  const number = new Intl.NumberFormat(locale)
  const height = Math.max(100, rows.length * 37)
  return (
    <div aria-hidden="true" className="min-w-0 text-xs" style={{height}}>
      <ResponsiveContainer width="100%" height="100%" initialDimension={{width: 270, height}}>
        <BarChart accessibilityLayer={false} data={rows} layout="vertical" margin={{right: 16}}>
          <XAxis type="number" allowDecimals={false} tickFormatter={value => number.format(value)} hide />
          <YAxis type="category" dataKey="name" width={108} tickLine={false} axisLine={false} tick={{fill: 'var(--color-muted)'}} />
          <Tooltip formatter={value => number.format(Number(value))} cursor={{fill: 'var(--color-surface)'}} />
          <Bar dataKey="count" fill="var(--color-primary)" maxBarSize={16} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
