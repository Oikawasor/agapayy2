import React, { useMemo, useState } from 'react';
import {
  BarChart2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MapPin,
  RotateCcw,
} from 'lucide-react';
import { AffectedArea } from '../types/resilink';
import { formatShortDateTime } from '../context/ResilinkContext';
import { TableFilterState } from './ModuleChrome';

interface AffectedAreasAnalyticsCardProps {
  filteredAreas: AffectedArea[];
  totalAreasCount: number;
  filters: TableFilterState;
  setFilters: React.Dispatch<React.SetStateAction<TableFilterState>>;
  onResetFilters: () => void;
  onInspectArea?: (area: AffectedArea) => void;
}

type DonutStatusKey = 'Affected' | 'Monitoring' | 'Cleared';

function getBarColor(area: AffectedArea): string {
  if (area.status === 'Cleared') return '#10B981';
  if (
    area.status === 'Affected' ||
    area.alertLevel === 'Warning' ||
    area.alertLevel === 'Severe'
  ) {
    return '#E11D48';
  }
  return '#F59E0B';
}

function getSeverityTextClass(area: AffectedArea): string {
  if (area.status === 'Cleared') return 'text-emerald-400';
  if (
    area.status === 'Affected' ||
    area.alertLevel === 'Warning' ||
    area.alertLevel === 'Severe'
  ) {
    return 'text-rose-400';
  }
  return 'text-[#F59E0B]';
}

function truncateLabel(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

export const AffectedAreasAnalyticsCard: React.FC<AffectedAreasAnalyticsCardProps> = ({
  filteredAreas,
  totalAreasCount,
  filters,
  setFilters,
  onResetFilters,
  onInspectArea,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);
  const [hoveredStatus, setHoveredStatus] = useState<DonutStatusKey | null>(null);

  const PASSABILITY_THRESHOLD_FT = 1.5;

  const peakDepth = useMemo(
    () =>
      filteredAreas.length > 0
        ? Math.max(...filteredAreas.map((a) => a.reportedSurfaceDepthFt))
        : 0,
    [filteredAreas]
  );

  // Y-axis range: default 0.0 ft to 3.0 ft, expanding cleanly in 0.5 ft steps if a user adds deeper zones
  const yMax = useMemo(() => {
    const rounded = Math.ceil(peakDepth * 2) / 2;
    return Math.max(3.0, rounded);
  }, [peakDepth]);

  const yTicks = useMemo(() => {
    const step = yMax <= 4.0 ? 0.5 : 1.0;
    const ticks: number[] = [];
    for (let v = 0; v <= yMax + 0.001; v += step) {
      ticks.push(Number(v.toFixed(1)));
    }
    return ticks;
  }, [yMax]);

  const statusBreakdown = useMemo(() => {
    const counts: Record<DonutStatusKey, number> = {
      Affected: 0,
      Monitoring: 0,
      Cleared: 0,
    };
    filteredAreas.forEach((a) => {
      if (a.status === 'Affected') counts.Affected += 1;
      else if (a.status === 'Monitoring') counts.Monitoring += 1;
      else if (a.status === 'Cleared') counts.Cleared += 1;
    });

    const total = filteredAreas.length;
    const items: {
      key: DonutStatusKey;
      label: string;
      color: string;
      dotClass: string;
      activeRingClass: string;
      count: number;
      pct: number;
    }[] = [
      {
        key: 'Affected',
        label: 'Active / Warning',
        color: '#E11D48',
        dotClass: 'bg-[#E11D48]',
        activeRingClass:
          'border-[#E11D48] bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-200',
        count: counts.Affected,
        pct: total > 0 ? Math.round((counts.Affected / total) * 100) : 0,
      },
      {
        key: 'Monitoring',
        label: 'Under monitoring',
        color: '#F59E0B',
        dotClass: 'bg-[#F59E0B]',
        activeRingClass:
          'border-[#F59E0B] bg-[#F59E0B]/15 text-amber-900 dark:text-amber-200',
        count: counts.Monitoring,
        pct: total > 0 ? Math.round((counts.Monitoring / total) * 100) : 0,
      },
      {
        key: 'Cleared',
        label: 'Cleared',
        color: '#10B981',
        dotClass: 'bg-[#10B981]',
        activeRingClass:
          'border-[#10B981] bg-[#10B981]/12 text-emerald-900 dark:text-emerald-200',
        count: counts.Cleared,
        pct: total > 0 ? Math.round((counts.Cleared / total) * 100) : 0,
      },
    ];
    return items;
  }, [filteredAreas]);

  // SVG Bar Chart Geometry
  const svgWidth = 640;
  const svgHeight = 282;
  const padLeft = 48;
  const padRight = 18;
  const padTop = 24;
  const padBottom = 76;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const thresholdY = padTop + plotH - (PASSABILITY_THRESHOLD_FT / yMax) * plotH;
  const hoveredArea =
    hoveredBarIdx !== null && filteredAreas[hoveredBarIdx]
      ? filteredAreas[hoveredBarIdx]
      : null;

  // Tooltip horizontal anchor percent (clamped so it stays cleanly inside the plot panel)
  const tooltipLeftPct = useMemo(() => {
    if (hoveredBarIdx === null || filteredAreas.length === 0) return 50;
    const slotW = plotW / filteredAreas.length;
    const centerX = padLeft + slotW * (hoveredBarIdx + 0.5);
    const rawPct = (centerX / svgWidth) * 100;
    return Math.min(76, Math.max(24, rawPct));
  }, [hoveredBarIdx, filteredAreas.length, plotW]);

  // SVG Donut Geometry
  const donutSize = 216;
  const cx = donutSize / 2;
  const cy = donutSize / 2;
  const radius = 74;
  const strokeWidth = 24;
  const circumference = 2 * Math.PI * radius;

  const activeSlices = useMemo(() => {
    const total = filteredAreas.length;
    if (total === 0) return [];
    const nonZero = statusBreakdown.filter((s) => s.count > 0);
    const gap = nonZero.length > 1 ? 3 : 0;
    let accumulatedLen = 0;

    return nonZero.map((slice) => {
      const rawLen = (slice.count / total) * circumference;
      const drawLen = Math.max(0, rawLen - gap);
      const offset = -accumulatedLen;
      accumulatedLen += rawLen;
      return {
        ...slice,
        drawLen,
        offset,
      };
    });
  }, [filteredAreas.length, statusBreakdown, circumference]);

  const hoveredSliceMeta = hoveredStatus
    ? statusBreakdown.find((s) => s.key === hoveredStatus) || null
    : null;

  const toggleStatusFilter = (statusKey: DonutStatusKey) => {
    setFilters((prev) => ({
      ...prev,
      statusFilter: prev.statusFilter === statusKey ? 'All' : statusKey,
    }));
  };

  const hasAnyFilter =
    filters.municipality !== 'All Batangas' ||
    filters.statusFilter !== 'All' ||
    filters.dateFrom !== '' ||
    filters.dateTo !== '' ||
    filters.search.trim() !== '';

  return (
    <section
      aria-label="Hazard Depth and Status Analytics"
      className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] overflow-hidden"
    >
      {/* Card Header */}
      <div className="px-4 py-3 border-b border-[#CBD5E1] dark:border-slate-700 bg-white/75 dark:bg-slate-900/45 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-[#F59E0B] shrink-0" />
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate">
              Hazard Depth &amp; Status Analytics
            </h2>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
            <span>{filteredAreas.length} of {totalAreasCount} hazard zones plotted</span>
            <span aria-hidden="true"> · </span>
            <span>Scope: {filters.municipality}</span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono tabular-nums">
              Peak {peakDepth.toFixed(1)} ft
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasAnyFilter && (
            <button
              type="button"
              onClick={onResetFilters}
              className="tactile inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#F59E0B] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3 text-[#F59E0B]" />
              <span>Reset filters</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-[#0F172A] dark:text-slate-100 hover:border-[#F59E0B] whitespace-nowrap shrink-0"
          >
            <span>{collapsed ? 'Show chart' : 'Hide chart'}</span>
            {collapsed ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Two-Panel Body (65% / 35% Split on Desktop) */}
      {!collapsed && (
        <div className="p-4 grid grid-cols-1 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] gap-4 items-stretch">
          {/* LEFT PANEL (65%): Surface Flood Depth Bar Chart */}
          <div className="rounded-xl border border-[#CBD5E1]/90 dark:border-slate-700/90 bg-white dark:bg-slate-900/55 p-4 flex flex-col justify-between min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div>
                <h3 className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                  Surface Flood Depth by Hazard Zone (ft)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Hover a zone bar for advisory level and verification timestamp
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#E11D48] inline-block" />
                  <span>Active / Warning</span>
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#F59E0B] inline-block" />
                  <span>Monitoring</span>
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#10B981] inline-block" />
                  <span>Cleared</span>
                </span>
              </div>
            </div>

            {filteredAreas.length === 0 ? (
              <div className="h-[240px] flex flex-col items-center justify-center text-center border border-dashed border-[#CBD5E1] dark:border-slate-700 rounded-lg p-4">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  No hazard zones match the active municipality, date, or status filters.
                </p>
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="mt-2.5 tactile inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#F59E0B] text-[#0B1220] hover:bg-amber-400"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset filters</span>
                </button>
              </div>
            ) : (
              <div className="relative w-full">
                {/* Dark-Slate Hover Tooltip */}
                {hoveredArea && (
                  <div
                    role="status"
                    style={{ left: `${tooltipLeftPct}%` }}
                    className="pointer-events-none absolute -top-1 -translate-x-1/2 z-20 w-64 rounded-xl bg-[#0B1220] text-white border border-slate-700 shadow-xl px-3 py-2.5 text-[11px] transition-opacity duration-150"
                  >
                    <div className="font-bold text-white leading-snug">
                      {hoveredArea.areaName}
                    </div>
                    <div className="text-slate-300 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3 h-3 text-[#F59E0B] shrink-0" />
                      <span>{hoveredArea.municipality}</span>
                    </div>
                    <div className="mt-2 pt-1.5 border-t border-slate-700/80 grid grid-cols-2 gap-1.5">
                      <div>
                        <div className="text-[10px] text-slate-400">Surface depth</div>
                        <div
                          className={`font-mono font-bold tabular-nums text-xs ${getSeverityTextClass(
                            hoveredArea
                          )}`}
                        >
                          {hoveredArea.reportedSurfaceDepthFt.toFixed(1)} ft
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Advisory / Status</div>
                        <div className="font-semibold text-slate-100">
                          {hoveredArea.alertLevel} · {hoveredArea.status}
                        </div>
                      </div>
                    </div>
                    <div className="mt-1.5 pt-1.5 border-t border-slate-700/80 flex items-center justify-between text-[10px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2
                          className={`w-3 h-3 ${
                            hoveredArea.locationVerifiedByStaff
                              ? 'text-[#10B981]'
                              : 'text-slate-500'
                          }`}
                        />
                        {hoveredArea.locationVerifiedByStaff ? 'Staff verified' : 'Unverified'}
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatShortDateTime(hoveredArea.updatedAt)}
                      </span>
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto pb-1">
                  <div
                    style={{
                      minWidth:
                        filteredAreas.length > 10
                          ? `${filteredAreas.length * 58}px`
                          : undefined,
                    }}
                  >
                    <svg
                      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                      className="w-full h-auto select-none overflow-visible"
                      role="img"
                      aria-label="Bar chart of surface flood depth in feet by hazard zone"
                    >
                  {/* Y-axis horizontal gridlines & labels */}
                  {yTicks.map((tick) => {
                    const y = padTop + plotH - (tick / yMax) * plotH;
                    const isBaseline = tick === 0;
                    return (
                      <g key={tick}>
                        <line
                          x1={padLeft}
                          x2={padLeft + plotW}
                          y1={y}
                          y2={y}
                          stroke={isBaseline ? '#94A3B8' : '#CBD5E1'}
                          strokeOpacity={isBaseline ? 0.65 : 0.4}
                          strokeWidth={isBaseline ? 1.2 : 1}
                        />
                        <text
                          x={padLeft - 8}
                          y={y + 3.5}
                          textAnchor="end"
                          className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {tick.toFixed(1)} ft
                        </text>
                      </g>
                    );
                  })}

                  {/* 1.5 ft Passability Threshold dashed reference line */}
                  <line
                    x1={padLeft}
                    x2={padLeft + plotW}
                    y1={thresholdY}
                    y2={thresholdY}
                    stroke="#D97706"
                    strokeWidth={1.6}
                    strokeDasharray="5 4"
                  />
                  <rect
                    x={padLeft + plotW - 156}
                    y={thresholdY - 17}
                    width={154}
                    height={14}
                    rx={3}
                    className="fill-white/90 dark:fill-slate-900/90"
                  />
                  <text
                    x={padLeft + plotW - 4}
                    y={thresholdY - 6}
                    textAnchor="end"
                    className="fill-amber-700 dark:fill-[#F59E0B] text-[9.5px] font-semibold"
                  >
                    1.5 ft Passability Threshold
                  </text>

                  {/* Bars & X-axis labels */}
                  {filteredAreas.map((area, idx) => {
                    const count = filteredAreas.length;
                    const slotW = plotW / count;
                    const barW = Math.min(48, Math.max(14, slotW * 0.52));
                    const barX = padLeft + slotW * idx + (slotW - barW) / 2;
                    const depth = Math.max(0, area.reportedSurfaceDepthFt);
                    const rawH = (depth / yMax) * plotH;
                    const barH = depth > 0 ? Math.max(4, rawH) : 3;
                    const barY = padTop + plotH - barH;
                    const barColor = getBarColor(area);
                    const isHovered = hoveredBarIdx === idx;
                    const shortArea = truncateLabel(area.areaName, count > 8 ? 11 : 15);
                    const shortMuni = truncateLabel(area.municipality, 13);
                    const labelAngle = count > 6 ? -26 : -18;
                    const labelX = barX + barW / 2;
                    const labelY = padTop + plotH + 13;

                    return (
                      <g
                        key={area.id}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredBarIdx(idx)}
                        onMouseLeave={() =>
                          setHoveredBarIdx((cur) => (cur === idx ? null : cur))
                        }
                        onFocus={() => setHoveredBarIdx(idx)}
                        onBlur={() =>
                          setHoveredBarIdx((cur) => (cur === idx ? null : cur))
                        }
                        onClick={() => onInspectArea?.(area)}
                        tabIndex={0}
                        role="button"
                        aria-label={`${area.areaName}, ${area.municipality}: ${depth.toFixed(
                          1
                        )} feet, ${area.alertLevel}, ${area.status}`}
                      >
                        {/* Full-column hover hit area */}
                        <rect
                          x={padLeft + slotW * idx}
                          y={padTop}
                          width={slotW}
                          height={plotH + padBottom - 8}
                          fill="transparent"
                        />

                        {/* Subtle active column backdrop */}
                        {isHovered && (
                          <rect
                            x={barX - 4}
                            y={padTop}
                            width={barW + 8}
                            height={plotH}
                            rx={6}
                            fill={barColor}
                            fillOpacity={0.08}
                          />
                        )}

                        {/* Bar shape */}
                        <rect
                          x={barX}
                          y={barY}
                          width={barW}
                          height={barH}
                          rx={depth > 0 ? 4 : 1.5}
                          fill={barColor}
                          fillOpacity={
                            hoveredBarIdx !== null && !isHovered
                              ? depth === 0
                                ? 0.35
                                : 0.6
                              : depth === 0
                              ? 0.55
                              : 0.94
                          }
                          stroke={isHovered ? '#0B1220' : 'none'}
                          strokeWidth={isHovered ? 1.5 : 0}
                          className="transition-opacity duration-150"
                        />

                        {/* Value label above bar */}
                        <text
                          x={barX + barW / 2}
                          y={Math.max(padTop - 4, barY - 6)}
                          textAnchor="middle"
                          className={`text-[10px] font-mono font-bold ${
                            isHovered
                              ? 'fill-[#0F172A] dark:fill-white'
                              : 'fill-slate-600 dark:fill-slate-300'
                          }`}
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {depth.toFixed(1)} ft
                        </text>

                        {/* Angled barangay + municipality label */}
                        <g transform={`translate(${labelX}, ${labelY}) rotate(${labelAngle})`}>
                          <text
                            x={0}
                            y={0}
                            textAnchor="end"
                            className={`text-[10px] font-semibold ${
                              isHovered
                                ? 'fill-[#0F172A] dark:fill-white'
                                : 'fill-slate-700 dark:fill-slate-300'
                            }`}
                          >
                            {shortArea}
                          </text>
                          <text
                            x={0}
                            y={11}
                            textAnchor="end"
                            className="fill-slate-500 dark:fill-slate-400 text-[9px]"
                          >
                            {shortMuni}
                          </text>
                        </g>
                      </g>
                    );
                  })}
                    </svg>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT PANEL (35%): Zone Status Breakdown Interactive Donut Chart */}
          <div className="rounded-xl border border-[#CBD5E1]/90 dark:border-slate-700/90 bg-white dark:bg-slate-900/55 p-4 flex flex-col justify-between min-w-0">
            <div>
              <h3 className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                Zone Status Breakdown
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Click any status below to filter the table
              </p>
            </div>

            {/* Interactive SVG Donut Ring */}
            <div className="flex items-center justify-center my-2">
              <div className="relative w-[176px] h-[176px] flex items-center justify-center">
                <svg
                  viewBox={`0 0 ${donutSize} ${donutSize}`}
                  className="w-full h-full overflow-visible"
                  role="img"
                  aria-label="Donut chart of hazard zone status distribution"
                >
                  {/* Background track */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={strokeWidth}
                    className="text-slate-200/80 dark:text-slate-800"
                  />

                  {/* Segments */}
                  <g transform={`rotate(-90 ${cx} ${cy})`}>
                    {activeSlices.map((slice) => {
                      const isHovered = hoveredStatus === slice.key;
                      const isSelected = filters.statusFilter === slice.key;
                      const dimmed =
                        hoveredStatus !== null && hoveredStatus !== slice.key;
                      return (
                        <circle
                          key={slice.key}
                          cx={cx}
                          cy={cy}
                          r={radius}
                          fill="none"
                          stroke={slice.color}
                          strokeWidth={isHovered || isSelected ? strokeWidth + 4 : strokeWidth}
                          strokeDasharray={`${slice.drawLen} ${circumference}`}
                          strokeDashoffset={slice.offset}
                          strokeOpacity={dimmed ? 0.35 : 1}
                          className="cursor-pointer transition-all duration-150"
                          onMouseEnter={() => setHoveredStatus(slice.key)}
                          onMouseLeave={() => setHoveredStatus(null)}
                          onClick={() => toggleStatusFilter(slice.key)}
                        />
                      );
                    })}
                  </g>
                </svg>

                {/* Center Total Count Readout */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                  <span className="text-3xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-white leading-none">
                    {hoveredSliceMeta ? hoveredSliceMeta.count : filteredAreas.length}
                  </span>
                  <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mt-1 leading-tight">
                    {hoveredSliceMeta
                      ? `${hoveredSliceMeta.label} (${hoveredSliceMeta.pct}%)`
                      : filteredAreas.length === 1
                      ? 'filtered zone'
                      : 'filtered zones'}
                  </span>
                </div>
              </div>
            </div>

            {/* Interactive Status Legend Filter Buttons */}
            <div className="space-y-1.5">
              {statusBreakdown.map((item) => {
                const isActive = filters.statusFilter === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleStatusFilter(item.key)}
                    onMouseEnter={() => setHoveredStatus(item.key)}
                    onMouseLeave={() => setHoveredStatus(null)}
                    aria-pressed={isActive}
                    className={`tactile w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                      isActive
                        ? item.activeRingClass
                        : 'border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-800/70 text-[#0F172A] dark:text-slate-200 hover:border-[#F59E0B]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${item.dotClass}`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[11px] shrink-0">
                      {item.count} ({item.pct}%)
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
