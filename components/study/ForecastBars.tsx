import type { ForecastPoint } from '@/lib/forecast';
import { monthAbbr } from '@/lib/dates';

interface ForecastBarsProps {
  points: ForecastPoint[];
  /** Altura máxima das barras em px (escala relativa ao maior valor). */
  height?: number;
}

/** Mini-gráfico de barras (Tailwind puro, sem lib de gráfico). Server component. */
export function ForecastBars({ points, height = 64 }: ForecastBarsProps) {
  const max = Math.max(1, ...points.map((p) => p.review + p.learning));

  if (points.every((p) => p.review + p.learning === 0)) {
    return <p className="text-xs text-ink-400">Sem vencimentos previstos no período.</p>;
  }

  return (
    <div className="flex items-end gap-0.5" role="img" aria-label="Previsão de vencimentos">
      {points.map((p, i) => {
        const total = p.review + p.learning;
        const reviewPx = Math.round((p.review / max) * height);
        const learningPx = Math.round((p.learning / max) * height);
        const dayNum = Number(p.day.split('-')[2]);
        const showLabel = i === 0 || p.day.endsWith('-01') || i === points.length - 1;
        return (
          <div
            key={p.day}
            className="flex flex-1 flex-col items-center justify-end"
            title={`${p.day}: ${p.review} revisões, ${p.learning} aprendizado`}
          >
            <div className="flex w-full flex-col items-stretch justify-end" style={{ height }}>
              {learningPx > 0 && (
                <div className="w-full bg-heat-2" style={{ height: learningPx }} />
              )}
              {reviewPx > 0 && <div className="w-full bg-heat-4" style={{ height: reviewPx }} />}
            </div>
            <span className="mt-0.5 h-3 text-[9px] leading-3 text-ink-500">
              {showLabel ? `${dayNum} ${monthAbbr(p.day)}`.trim() : ''}
            </span>
          </div>
        );
      })}
    </div>
  );
}
