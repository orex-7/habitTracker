import { INTENSITY_LEVELS, INTENSITY_CLASS, type IntensityLevel } from '@/lib/heatmap';

export function HeatmapLegend() {
  return (
    <div className="flex items-center gap-2 text-xs text-ink-400">
      <span>Menos</span>
      <div className="flex gap-1">
        {INTENSITY_LEVELS.map((level: IntensityLevel) => (
          <span
            key={level}
            aria-hidden
            className={`h-3 w-3 rounded-sm ${INTENSITY_CLASS[level]}`}
          />
        ))}
      </div>
      <span>Mais</span>
    </div>
  );
}
