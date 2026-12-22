import { useMemo, useState } from 'react';
import type { AttendanceTrendPoint } from '../data/schoolData';

export type TrendRange = '1W' | '1M' | 'Term';
type ChartMode = 'line' | 'bar';

export function AttendanceChart({
  data: trendData,
}: {
  data: Record<TrendRange, AttendanceTrendPoint[]>;
}) {
  const [range, setRange] = useState<TrendRange>('1W');
  const [mode, setMode] = useState<ChartMode>('line');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const data = trendData[range] ?? [];
  const activeIndex =
    hoveredIndex !== null && hoveredIndex < data.length
      ? hoveredIndex
      : Math.max(0, data.length - 1);

  const periodStats = useMemo(() => {
    const avgAtt = data.reduce((sum, d) => sum + d.attendancePct, 0) / Math.max(1, data.length);
    const highestAtt = data.length ? Math.max(...data.map((d) => d.attendancePct)) : 0;
    const attDelta =
      data.length > 1
        ? (data[data.length - 1]?.attendancePct ?? 0) - (data[0]?.attendancePct ?? 0)
        : 0;
    return {
      avgAtt: avgAtt.toFixed(1),
      highestAtt: highestAtt.toFixed(1),
      attDelta: (attDelta >= 0 ? '+' : '') + attDelta.toFixed(1),
      positive: attDelta >= 0,
    };
  }, [data]);

  const points = useMemo(() => {
    const count = data.length;
    return data.map((d, idx) => {
      const xPct = count <= 1 ? 50 : (idx / (count - 1)) * 100;
      const yPct = Math.max(0, Math.min(100, 100 - d.attendancePct));
      return { ...d, xPct, yPct };
    });
  }, [data]);

  const linePath = useMemo(() => {
    if (points.length === 0) return '';
    if (points.length === 1) {
      return `M 0 ${points[0]!.yPct} L 100 ${points[0]!.yPct}`;
    }
    let d = `M ${points[0]!.xPct} ${points[0]!.yPct}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i]!;
      const p1 = points[i + 1]!;
      const cx = (p0.xPct + p1.xPct) / 2;
      d += ` C ${cx} ${p0.yPct}, ${cx} ${p1.yPct}, ${p1.xPct} ${p1.yPct}`;
    }
    return d;
  }, [points]);

  const areaPath = useMemo(() => {
    if (!linePath || points.length === 0) return '';
    const lastX = points.length === 1 ? 100 : points[points.length - 1]!.xPct;
    const firstX = points.length === 1 ? 0 : points[0]!.xPct;
    return `${linePath} L ${lastX} 100 L ${firstX} 100 Z`;
  }, [linePath, points]);

  const activePoint = points[activeIndex] ?? null;

  return (
    <section className="bg-white rounded-[22px] p-5 sm:p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] border border-neutral-200/60 flex flex-col justify-between h-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-neutral-100">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[17px] font-semibold text-neutral-950 tracking-tight">
              Daily Attendance Analytics
            </h2>
            {data.length > 0 && (
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums ${
                  periodStats.positive
                    ? 'bg-[#ECFDF5] text-[#059669]'
                    : 'bg-[#FFF1F2] text-[#DC2626]'
                }`}
              >
                {periodStats.attDelta}% period
              </span>
            )}
          </div>
          <p className="text-xs text-neutral-500 mt-0.5">
            Plots daily class register attendance rates across the school against the 95% target
            benchmark.
          </p>
          <p className="text-sm text-neutral-600 mt-1.5 tabular-nums">
            Period average{' '}
            <strong className="text-neutral-950 font-semibold">{periodStats.avgAtt}%</strong>
            <span aria-hidden="true" className="mx-2">
              ·
            </span>
            Peak{' '}
            <strong className="text-neutral-950 font-semibold">{periodStats.highestAtt}%</strong>
            <span aria-hidden="true" className="mx-2">
              ·
            </span>
            Benchmark 95%
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center p-1 rounded-xl bg-[#F3F4F8] border border-[#E4E7EC]">
            {(
              [
                { id: 'line', label: 'Trend' },
                { id: 'bar', label: 'Bars' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  mode === m.id
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center p-1 rounded-xl bg-[#F3F4F8] border border-[#E4E7EC]">
            {(['1W', '1M', 'Term'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setRange(item);
                  setHoveredIndex(null);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  range === item ? 'bg-[#0F172A] text-white' : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs font-medium text-[#475569] mt-4 mb-3">
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-1 rounded-full bg-[#0284C7]" aria-hidden="true" />
          Daily Attendance Rate (%)
        </span>
        <span className="inline-flex items-center gap-2 text-[#059669]">
          <span className="w-4 border-t-2 border-dashed border-[#10B981]" aria-hidden="true" />
          95% Target Benchmark
        </span>
      </div>

      {!activePoint ? (
        <div className="flex-1 min-h-[220px] flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] py-10 px-6 text-center">
          <p className="text-sm font-semibold text-[#334155]">
            No attendance registers recorded for this period yet.
          </p>
          <p className="mt-1.5 text-sm text-[#64748B] max-w-md">
            Once class teachers submit daily registers or the office marks a cover register, daily
            attendance analytics will populate here.
          </p>
        </div>
      ) : (
        <div className="space-y-3 pt-1">
          {/* Responsive Plot Area with crisp HTML axis labels */}
          <div className="flex items-stretch gap-3">
            {/* Y Axis */}
            <div className="flex flex-col justify-between text-right text-xs font-medium text-[#64748B] tabular-nums py-0.5 select-none w-9 shrink-0">
              <span>100%</span>
              <span>75%</span>
              <span>50%</span>
              <span>25%</span>
              <span>0%</span>
            </div>

            {/* Plot Canvas */}
            <div
              className="relative flex-1 h-[220px] sm:h-[236px] select-none"
              onMouseLeave={() => setHoveredIndex(null)}
            >
              {/* Horizontal Gridlines */}
              {[0, 25, 50, 75, 100].map((pct) => (
                <div
                  key={pct}
                  style={{ top: `${pct}%` }}
                  className="absolute inset-x-0 border-t border-[#F1F5F9]"
                />
              ))}

              {/* 95% Benchmark Dashed Line */}
              <div
                style={{ top: '5%' }}
                className="absolute inset-x-0 border-t border-dashed border-[#10B981]/80 pointer-events-none"
              />

              {mode === 'line' ? (
                <>
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full overflow-visible"
                    role="img"
                    aria-label="Daily attendance trend curve"
                  >
                    <defs>
                      <linearGradient id="schAttArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0284C7" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#0284C7" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>
                    <path d={areaPath} fill="url(#schAttArea)" />
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#0284C7"
                      strokeWidth="2.5"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>

                  {/* Interactive Hover Columns + Crisp HTML Dots */}
                  {points.map((pt, idx) => {
                    const isActive = idx === activeIndex;
                    return (
                      <div key={pt.label}>
                        <div
                          style={{ left: `${pt.xPct}%` }}
                          className="absolute inset-y-0 -translate-x-1/2 w-8 sm:w-10 cursor-pointer z-10"
                          onMouseEnter={() => setHoveredIndex(idx)}
                          onClick={() => setHoveredIndex(idx)}
                        />
                        <span
                          style={{ left: `${pt.xPct}%`, top: `${pt.yPct}%` }}
                          className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-all ${
                            isActive
                              ? 'w-3.5 h-3.5 bg-[#0284C7] ring-4 ring-[#0284C7]/20 border-2 border-white z-20'
                              : 'w-2 h-2 bg-[#0284C7]/70 border border-white'
                          }`}
                        />
                      </div>
                    );
                  })}
                </>
              ) : (
                <div className="absolute inset-0 flex items-end justify-between gap-2 px-1">
                  {points.map((pt, idx) => {
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={pt.label}
                        type="button"
                        onMouseEnter={() => setHoveredIndex(idx)}
                        onClick={() => setHoveredIndex(idx)}
                        className="flex-1 h-full flex items-end justify-center cursor-pointer group"
                        aria-label={`${pt.fullName}: ${pt.attendancePct}%`}
                      >
                        <div
                          style={{ height: `${Math.max(4, pt.attendancePct)}%` }}
                          className={`w-full max-w-[36px] rounded-t-lg transition-all ${
                            isActive
                              ? 'bg-[#0284C7]'
                              : 'bg-[#0284C7]/35 group-hover:bg-[#0284C7]/65'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Crisp Tooltip */}
              <div
                style={{
                  left: `${activePoint.xPct}%`,
                  top: `${Math.min(72, Math.max(18, activePoint.yPct))}%`,
                  transform:
                    activePoint.xPct >= 65 ? 'translate(-108%, -50%)' : 'translate(10%, -50%)',
                }}
                className="hidden sm:block pointer-events-none absolute z-30 bg-white rounded-xl px-3.5 py-2.5 border border-[#E4E7EC] shadow-lg min-w-[160px]"
              >
                <p className="text-xs font-semibold text-[#0F172A] pb-1 mb-1 border-b border-[#F1F5F9]">
                  {activePoint.fullName}
                </p>
                <div className="flex items-center justify-between gap-3 text-xs text-[#475569]">
                  <span>Attendance</span>
                  <span className="font-bold text-[#0284C7] tabular-nums">
                    {activePoint.attendancePct}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* X Axis Labels */}
          <div className="flex items-center justify-between pl-12 text-xs font-medium text-[#64748B] tabular-nums">
            {points.map((pt, idx) => (
              <span
                key={pt.label}
                className={idx === activeIndex ? 'text-[#0F172A] font-semibold' : 'truncate'}
              >
                {pt.label}
              </span>
            ))}
          </div>

          {/* Mobile Readout */}
          <div className="sm:hidden px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#E4E7EC] flex items-center justify-between text-sm">
            <span className="font-semibold text-[#0F172A]">{activePoint.fullName}</span>
            <span className="font-bold text-[#0284C7] tabular-nums">
              {activePoint.attendancePct}%
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
