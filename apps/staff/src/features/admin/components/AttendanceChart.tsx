/* eslint-disable @typescript-eslint/ban-ts-comment -- verbatim reference port, see below */
// @ts-nocheck - verbatim port of reference admin UI (was compiled without strict mode)
import { useMemo, useState } from 'react';
import type { AttendanceTrendPoint } from '../data/schoolData';

export type TrendRange = '1W' | '1M' | 'Term';
type SeriesFilter = 'both' | 'attendance' | 'marks';

export function AttendanceChart({
  data: trendData,
}: {
  data: Record<TrendRange, AttendanceTrendPoint[]>;
}) {
  const [range, setRange] = useState<TrendRange>('1W');
  const [series, setSeries] = useState<SeriesFilter>('both');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const data = trendData[range] ?? [];
  const activeIndex =
    hoveredIndex !== null && hoveredIndex < data.length ? hoveredIndex : Math.max(0, data.length - 1);

  const width = 640;
  const height = 228;
  const padLeft = 42;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 28;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;
  const yTicks = [100, 75, 50, 25, 0];
  const targetY = padTop + (1 - 95 / 100) * plotHeight;

  const points = useMemo(() => {
    const count = data.length;
    return data.map((d, idx) => {
      const x = padLeft + (count === 1 ? plotWidth / 2 : (idx / (count - 1)) * plotWidth);
      const yAtt = padTop + (1 - d.attendancePct / 100) * plotHeight;
      const yMarks = padTop + (1 - d.marksPct / 100) * plotHeight;
      return { ...d, x, yAtt, yMarks };
    });
  }, [data, plotHeight, plotWidth]);

  const periodStats = useMemo(() => {
    const avgAtt =
      data.reduce((sum, d) => sum + d.attendancePct, 0) / Math.max(1, data.length);
    const latestMarks = data[data.length - 1]?.marksPct ?? 0;
    const attDelta =
      data.length > 1 ? data[data.length - 1].attendancePct - data[0].attendancePct : 0;
    return {
      avgAtt: avgAtt.toFixed(1),
      latestMarks: latestMarks.toFixed(0),
      attDelta: (attDelta >= 0 ? '+' : '') + attDelta.toFixed(1),
      positive: attDelta >= 0,
    };
  }, [data]);

  const buildSmoothAreaPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return '';
    const baselineY = padTop + plotHeight;
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = (p0.x + p1.x) / 2;
      d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    d += ` L ${pts[pts.length - 1].x} ${baselineY} L ${pts[0].x} ${baselineY} Z`;
    return d;
  };

  const buildSmoothLinePath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return '';
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = (p0.x + p1.x) / 2;
      d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  };

  const attAreaPath = buildSmoothAreaPath(points.map((p) => ({ x: p.x, y: p.yAtt })));
  const marksAreaPath = buildSmoothAreaPath(points.map((p) => ({ x: p.x, y: p.yMarks })));
  const attLinePath = buildSmoothLinePath(points.map((p) => ({ x: p.x, y: p.yAtt })));
  const marksLinePath = buildSmoothLinePath(points.map((p) => ({ x: p.x, y: p.yMarks })));

  const activePoint = points[activeIndex] ?? points[0];
  const tooltipOnLeft = activeIndex >= points.length - 2;
  const tooltipLeftPct = activePoint ? (activePoint.x / width) * 100 : 0;

  const showAtt = series === 'both' || series === 'attendance';
  const showMarks = series === 'both' || series === 'marks';

  return (
    <section className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E4E7EC] flex flex-col justify-between h-full">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#F1F3F6]">
        <div>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2 className="text-[16px] font-semibold text-[#0F172A] tracking-tight">
              Attendance &amp; Marks Trend
            </h2>
            <span
              className={`text-[12px] font-semibold tabular-nums ${
                periodStats.positive ? 'text-[#059669]' : 'text-[#DC2626]'
              }`}
            >
              {periodStats.attDelta}% period
            </span>
          </div>
          <p className="text-[12.5px] text-[#64748B] mt-1 tabular-nums">
            Period avg attendance <strong className="text-[#0F172A] font-medium">{periodStats.avgAtt}%</strong>
            <span aria-hidden="true" className="mx-1.5">·</span>
            Latest marks <strong className="text-[#0F172A] font-medium">{periodStats.latestMarks}%</strong>
            <span aria-hidden="true" className="mx-1.5">·</span>
            Target 95%
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Segmented Series Toggle */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F3F4F8] border border-[#E4E7EC]">
            {(
              [
                { id: 'both', label: 'All' },
                { id: 'attendance', label: 'Attendance' },
                { id: 'marks', label: 'Marks' },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSeries(s.id)}
                className={`min-h-[28px] px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  series === s.id
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* Segmented Timeframe Toggle */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F3F4F8] border border-[#E4E7EC]">
            {(['1W', '1M', 'Term'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setRange(item);
                  setHoveredIndex(null);
                }}
                className={`min-h-[28px] px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  range === item
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] font-medium text-[#475569] mt-3.5 mb-2">
        {showAtt && (
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-0.5 rounded-full bg-[#0284C7]" aria-hidden="true" />
            Daily Attendance %
          </span>
        )}
        {showMarks && (
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-0.5 rounded-full bg-[#5B3DF5]" aria-hidden="true" />
            Marks Entered %
          </span>
        )}
        <span className="inline-flex items-center gap-2 text-[#059669]">
          <span className="w-3.5 border-t border-dashed border-[#10B981]" aria-hidden="true" />
          95% Target
        </span>
      </div>

      {!activePoint ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E4E7EC] bg-[#F9FAFB] py-12 px-4 text-center">
          <p className="text-[13px] font-medium text-[#475569]">
            No attendance or marks activity recorded for this range yet.
          </p>
          <p className="mt-1 text-[12px] text-[#64748B]">
            Daily attendance registers and mark submissions will appear here once recorded.
          </p>
        </div>
      ) : (
        <>
          <div className="relative w-full select-none">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-auto max-h-[300px] overflow-visible"
              role="img"
              aria-label="Attendance and marks submission trend chart"
              onMouseLeave={() => setHoveredIndex(null)}
            >
              <defs>
                <linearGradient id="schAttGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0284C7" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#0284C7" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="schMarksGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#5B3DF5" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#5B3DF5" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {yTicks.map((tick) => {
                const y = padTop + (1 - tick / 100) * plotHeight;
                return (
                  <g key={tick}>
                    <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#F1F3F6" strokeWidth="1" />
                    <text x={0} y={y + 4} fill="#64748B" fontSize="11" fontWeight="500" className="tabular-nums">
                      {tick}%
                    </text>
                  </g>
                );
              })}

              {/* 95% Attendance Target Benchmark */}
              <line
                x1={padLeft}
                y1={targetY}
                x2={width - padRight}
                y2={targetY}
                stroke="#10B981"
                strokeWidth="1.2"
                strokeDasharray="4 4"
                opacity="0.8"
              />

              {showAtt && (
                <>
                  <path d={attAreaPath} fill="url(#schAttGrad)" />
                  <path d={attLinePath} fill="none" stroke="#0284C7" strokeWidth="2.1" />
                </>
              )}

              {showMarks && (
                <>
                  <path d={marksAreaPath} fill="url(#schMarksGrad)" />
                  <path d={marksLinePath} fill="none" stroke="#5B3DF5" strokeWidth="2.2" />
                </>
              )}

              <line
                x1={activePoint.x}
                y1={padTop}
                x2={activePoint.x}
                y2={padTop + plotHeight}
                stroke="#CBD5E1"
                strokeWidth="1.25"
                strokeDasharray="3 3"
              />

              {showAtt && (
                <circle cx={activePoint.x} cy={activePoint.yAtt} r="4.5" fill="#0284C7" stroke="#FFFFFF" strokeWidth="2" />
              )}
              {showMarks && (
                <circle cx={activePoint.x} cy={activePoint.yMarks} r="4.5" fill="#5B3DF5" stroke="#FFFFFF" strokeWidth="2" />
              )}

              {points.map((pt, idx) => (
                <text
                  key={pt.label}
                  x={pt.x}
                  y={height - 6}
                  textAnchor="middle"
                  fill={idx === activeIndex ? '#0F172A' : '#64748B'}
                  fontSize="11.5"
                  fontWeight={idx === activeIndex ? '600' : '500'}
                >
                  {pt.label}
                </text>
              ))}

              {points.map((pt, idx) => {
                const step = points.length > 1 ? plotWidth / (points.length - 1) : plotWidth;
                const rectX = idx === 0 ? padLeft : pt.x - step / 2;
                const rectW = idx === 0 || idx === points.length - 1 ? step / 2 : step;
                return (
                  <rect
                    key={`hit-${pt.label}`}
                    x={rectX}
                    y={padTop}
                    width={rectW}
                    height={plotHeight + padBottom}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIndex(idx)}
                    onClick={() => setHoveredIndex(idx)}
                  />
                );
              })}
            </svg>

            <div
              style={{
                left: `${tooltipLeftPct}%`,
                transform: tooltipOnLeft ? 'translate(-108%, -50%)' : 'translate(12%, -50%)',
                top: '48%',
              }}
              className="hidden sm:block pointer-events-none absolute z-10 bg-white rounded-xl px-3.5 py-2.5 border border-[#E4E7EC] shadow-md min-w-[164px] transition-all duration-150"
            >
              <p className="text-[12px] font-semibold text-[#0F172A] pb-1 mb-1.5 border-b border-[#F1F3F6]">
                {activePoint.fullName}
              </p>
              {showAtt && (
                <div className="flex items-center justify-between gap-3 text-[11.5px] text-[#475569] mb-1">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-0.5 rounded-full bg-[#0284C7] shrink-0" />
                    Attendance
                  </span>
                  <span className="font-semibold text-[#0F172A] tabular-nums">
                    {activePoint.attendancePct}%
                  </span>
                </div>
              )}
              {showMarks && (
                <div className="flex items-center justify-between gap-3 text-[11.5px] text-[#475569]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-0.5 rounded-full bg-[#5B3DF5] shrink-0" />
                    Marks
                  </span>
                  <span className="font-semibold text-[#0F172A] tabular-nums">
                    {activePoint.marksPct}%
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Compact tap readout for small mobile viewports */}
          <div className="sm:hidden mt-3 px-3 py-2 rounded-lg bg-[#F6F7FA] border border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <span className="font-semibold text-[#0F172A]">{activePoint.fullName}</span>
            <div className="flex items-center gap-3 tabular-nums text-[#475569]">
              {showAtt && (
                <span className="text-[#0284C7] font-medium">Att: {activePoint.attendancePct}%</span>
              )}
              {showMarks && (
                <span className="text-[#5B3DF5] font-medium">Marks: {activePoint.marksPct}%</span>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
