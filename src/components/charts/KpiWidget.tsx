import React from 'react';
import { WidgetConfig, Measure, ColumnMeta } from '../../types/dashboard';
import { calculateKpi, formatMetric, getPaletteColors } from '../../utils/dataEngine';
import { TrendingUp, Target } from 'lucide-react';

interface KpiWidgetProps {
  records: any[];
  config: WidgetConfig;
  measures?: Measure[];
  columns?: ColumnMeta[];
}

export const KpiWidget: React.FC<KpiWidgetProps> = ({
  records,
  config,
  measures = [],
  columns = [],
}) => {
  const { value } = calculateKpi(
    records,
    config.metric,
    config.aggregation,
    measures,
    columns
  );

  const colors = getPaletteColors(config.colorPalette);
  const accentColor = colors[0] || '#E05E10';

  const goal = config.benchmarkGoal;
  const progressPct = goal && goal > 0 ? Math.min(100, Math.round((value / goal) * 100)) : null;
  const isGoalReached = progressPct !== null && progressPct >= 100;

  const isCompactCard = (config.height ?? 128) <= 116 || (config.width ?? 360) <= 220;

  return (
    <div className="flex flex-col justify-center h-full min-h-0 overflow-hidden">
      <div className="flex items-baseline justify-between gap-2 min-w-0">
        <div
          className={`font-bold font-mono tabular-nums tracking-tight text-[#252423] truncate ${
            isCompactCard ? 'text-2xl' : 'text-3xl'
          }`}
        >
          {formatMetric(value, {
            prefix: config.prefix,
            suffix: config.suffix,
            compact: value > 1_000_000,
          })}
        </div>

        {progressPct !== null && (
          <div className="flex items-center gap-1 text-xs font-mono tabular-nums">
            {isGoalReached ? (
              <span className="text-[#107C10] flex items-center gap-1 font-semibold">
                <TrendingUp className="w-3.5 h-3.5" />
                {progressPct}%
              </span>
            ) : (
              <span className="text-[#605E5C] flex items-center gap-1 font-medium">
                <Target className="w-3.5 h-3.5" />
                {progressPct}% of goal
              </span>
            )}
          </div>
        )}
      </div>

      {goal && (
        <div className="mt-3">
          <div className="flex justify-between text-[11px] text-[#605E5C] mb-1">
            <span>Target: {formatMetric(goal, { prefix: config.prefix, compact: true })}</span>
            <span className="font-mono tabular-nums">
              {formatMetric(Math.max(0, goal - value), { prefix: config.prefix, compact: true })}{' '}
              {value >= goal ? 'surpassed' : 'remaining'}
            </span>
          </div>
          <div className="w-full h-1.5 bg-[#EDEBE9] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.min(100, progressPct || 0)}%`,
                backgroundColor: accentColor,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
