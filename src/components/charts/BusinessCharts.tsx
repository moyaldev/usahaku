import React, { useMemo, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  ChartOptions,
  ScriptableContext,
} from 'chart.js';
import { Line, Bar } from 'react-chartjs-2';
import { usePreferences } from '../../context/PreferencesContext';
import { formatIDR, formatIDRCompact } from '../../utils/formatters';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface MiniBarSparkGraphicProps {
  values: number[];
  tone?: 'emerald' | 'coral' | 'dark-emerald';
}

export const MiniBarSparkGraphic: React.FC<MiniBarSparkGraphicProps> = ({
  values,
  tone = 'emerald',
}) => {
  const padded = values.length >= 6 ? values.slice(-6) : [...Array(6 - values.length).fill(15), ...values];
  const max = Math.max(1, ...padded);

  return (
    <div className="flex items-end gap-[5px] h-11 shrink-0" aria-hidden="true">
      {padded.map((val, idx) => {
        const pct = val <= 0 ? 18 : Math.max(22, Math.round((val / max) * 100));
        const isAccent = idx === 1 || idx === 3 || idx === 5;
        let barColor = '';
        if (tone === 'dark-emerald') {
          barColor = isAccent ? 'bg-[#22C55E]' : 'bg-[#1D4428]';
        } else if (tone === 'coral') {
          barColor = isAccent ? 'bg-[#EF4444]' : 'bg-[#FECACA] dark:bg-[#7F1D1D]';
        } else {
          barColor = isAccent ? 'bg-[#22C55E]' : 'bg-[#DCFCE7] dark:bg-[#1D4428]';
        }
        return (
          <span
            key={idx}
            style={{ height: `${pct}%` }}
            className={`w-[5px] rounded-full transition-all duration-300 ${barColor}`}
          />
        );
      })}
    </div>
  );
};

interface InlineTrendSvgProps {
  values: number[];
  positive?: boolean;
}

export const InlineTrendSvg: React.FC<InlineTrendSvgProps> = ({
  values,
  positive = true,
}) => {
  const pts = values.length >= 2 ? values : [20, 35, 28, 45, 42, 60];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(1, max - min);
  const width = 74;
  const height = 24;

  const coords = pts.map((v, i) => {
    const x = (i / Math.max(1, pts.length - 1)) * (width - 4) + 2;
    const y = height - 3 - ((v - min) / span) * (height - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const stroke = positive ? '#22C55E' : '#EF4444';
  const fillPts = `2,${height} ${coords.join(' ')} ${width - 2},${height}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible shrink-0"
      aria-hidden="true"
    >
      <polygon points={fillPts} fill={positive ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)'} />
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
    </svg>
  );
};

interface IndexHistogramChartProps {
  labels: string[];
  values: number[];
  axisMarkers?: string[];
  heightClass?: string;
}

export const IndexHistogramChart: React.FC<IndexHistogramChartProps> = ({
  labels,
  values,
  axisMarkers,
  heightClass = 'h-48',
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxVal = Math.max(1, ...values);
  const nonZeroValues = values.filter((v) => v > 0);
  const avgVal =
    nonZeroValues.length > 0
      ? nonZeroValues.reduce((a, b) => a + b, 0) / nonZeroValues.length
      : 0;
  const avgPct = avgVal > 0 ? Math.min(88, Math.max(14, Math.round((avgVal / maxVal) * 100))) : 45;

  let peakIdx = 0;
  for (let i = 1; i < values.length; i++) {
    if (values[i] >= values[peakIdx]) peakIdx = i;
  }
  const hasRealData = values.some((v) => v > 0);
  const splitIdx = Math.floor(values.length * 0.44);

  const yTicks = [maxVal, Math.round(maxVal * 0.66), Math.round(maxVal * 0.33), 0];

  return (
    <div className="space-y-2">
      <div className="flex items-stretch gap-3">
        {/* Subtle Y-Axis Labels */}
        <div className="hidden sm:flex flex-col justify-between text-[10px] font-mono tabular-nums text-[#9CA3AF] py-1 shrink-0 w-11 text-right">
          {yTicks.map((tk, i) => (
            <span key={i}>{tk === 0 ? '0' : formatIDRCompact(tk)}</span>
          ))}
        </div>

        {/* Histogram Plot Area */}
        <div className={`flex-1 ${heightClass} relative flex items-end gap-[4px] sm:gap-[6px] pt-8 pb-1 border-b border-[#E9ECEF]`}>
          {/* Subtle Horizontal Grid Hairlines */}
          <div className="absolute inset-x-0 top-6 bottom-1 flex flex-col justify-between pointer-events-none" aria-hidden="true">
            <span className="border-t border-[#F1F3F5] w-full" />
            <span className="border-t border-[#F1F3F5] w-full" />
            <span className="border-t border-[#F1F3F5] w-full" />
          </div>

          {/* Horizontal Dashed Benchmark / Peak Line */}
          {hasRealData && (
            <div
              style={{ bottom: `${avgPct}%` }}
              className="absolute inset-x-0 border-t border-dashed border-[#6B7280]/55 pointer-events-none z-10"
            />
          )}

          {values.map((val, idx) => {
            const pct = val <= 0 ? 6 : Math.max(10, Math.round((val / maxVal) * 100));
            const isPeak = hasRealData && idx === peakIdx;
            const isRecent = idx >= splitIdx;
            const isHovered = hoveredIdx === idx;

            let barTone = 'bg-[#E5E7EB] dark:bg-[#233228]';
            if (isPeak) {
              barTone = 'bg-[#111827] dark:bg-white';
            } else if (isRecent) {
              barTone = isHovered ? 'bg-[#16A34A]' : 'bg-[#22C55E]';
            } else if (isHovered) {
              barTone = 'bg-[#9CA3AF]';
            }

            return (
              <div
                key={`${labels[idx] || idx}_${idx}`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="flex-1 h-full flex items-end justify-center relative cursor-pointer group"
              >
                {/* Floating Dark Pill Badge on Peak Bar (or currently hovered bar) */}
                {(isHovered || (hoveredIdx === null && isPeak)) && (
                  <div
                    className={`absolute -top-0.5 left-1/2 -translate-x-1/2 z-20 px-2.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums font-semibold whitespace-nowrap shadow-md pointer-events-none ${
                      isHovered
                        ? 'bg-[#111827] text-white'
                        : 'bg-[#111827] text-white'
                    }`}
                  >
                    {isHovered ? `${labels[idx]} · ${formatIDRCompact(val)}` : formatIDRCompact(val)}
                  </div>
                )}

                <div
                  style={{ height: `${pct}%` }}
                  className={`w-full max-w-[7px] rounded-t-full transition-all duration-200 ${barTone}`}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* X-Axis Period Markers */}
      {axisMarkers && axisMarkers.length > 0 && (
        <div className="sm:pl-14 flex items-center justify-between text-[10px] font-medium text-[#9CA3AF] px-1">
          {axisMarkers.map((m, i) => (
            <span key={i}>{m}</span>
          ))}
        </div>
      )}
    </div>
  );
};

interface MiniSparklineChartProps {
  labels: string[];
  values: number[];
  showXAxis?: boolean;
  heightClass?: string;
  strokeColor?: string;
}

export const MiniSparklineChart: React.FC<MiniSparklineChartProps> = ({
  labels,
  values,
  showXAxis = false,
  heightClass = 'h-24',
  strokeColor,
}) => {
  const { theme } = usePreferences();
  const isDark = theme === 'dark';
  const lineHex = strokeColor || (isDark ? '#4ADE80' : '#22C55E');

  const chartData = useMemo(
    () => ({
      labels,
      datasets: [
        {
          data: values,
          borderColor: lineHex,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 4,
          pointHoverBackgroundColor: lineHex,
          pointHoverBorderColor: isDark ? '#141D17' : '#FFFFFF',
          pointHoverBorderWidth: 2,
          tension: 0.42,
          fill: true,
          backgroundColor: (ctx: ScriptableContext<'line'>) => {
            const chart = ctx.chart;
            const { chartArea } = chart;
            if (!chartArea) {
              return 'rgba(34, 197, 94, 0.14)';
            }
            const gradient = chart.ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
            gradient.addColorStop(0, 'rgba(34, 197, 94, 0.22)');
            gradient.addColorStop(1, 'rgba(34, 197, 94, 0)');
            return gradient;
          },
        },
      ],
    }),
    [isDark, labels, lineHex, values]
  );

  const options: ChartOptions<'line'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#111827',
          padding: 8,
          cornerRadius: 10,
          displayColors: false,
          titleFont: { family: 'Plus Jakarta Sans, sans-serif', size: 11, weight: 600 },
          bodyFont: { family: 'Poppins, sans-serif', size: 11, weight: 600 },
          callbacks: {
            label: (ctx) => formatIDR(Number(ctx.parsed.y || 0)),
          },
        },
      },
      scales: {
        x: {
          display: showXAxis,
          border: { display: false },
          grid: { display: false },
          ticks: {
            color: isDark ? '#9CA3AF' : '#6B7280',
            font: { family: 'Poppins, sans-serif', size: 10 },
            maxRotation: 0,
            autoSkip: true,
          },
        },
        y: {
          display: false,
          grace: '15%',
        },
      },
    }),
    [isDark, showXAxis]
  );

  return (
    <div className={heightClass}>
      <Line data={chartData} options={options} />
    </div>
  );
};

interface SalesTrendChartProps {
  labels: string[];
  revenueSeries: number[];
  profitSeries: number[];
  heightClass?: string;
}

export const SalesTrendChart: React.FC<SalesTrendChartProps> = ({
  labels,
  revenueSeries,
  profitSeries,
  heightClass = 'h-72',
}) => {
  const { theme, t } = usePreferences();
  const isDark = theme === 'dark';
  const tickColor = isDark ? '#9CA3AF' : '#6B7280';
  const gridColor = isDark ? '#233228' : '#E9ECEF';

  const chartData = {
    labels,
    datasets: [
      {
        label: t('Omzet Penjualan', 'Sales Revenue'),
        data: revenueSeries,
        borderColor: '#22C55E',
        backgroundColor: 'rgba(34, 197, 94, 0.14)',
        borderWidth: 2.5,
        pointRadius: 3.5,
        pointHoverRadius: 6,
        pointBackgroundColor: isDark ? '#141D17' : '#FFFFFF',
        pointBorderColor: '#22C55E',
        pointBorderWidth: 2,
        tension: 0.35,
        fill: true,
      },
      {
        label: t('Laba Kotor', 'Gross Profit'),
        data: profitSeries,
        borderColor: isDark ? '#E5E7EB' : '#111827',
        backgroundColor: 'rgba(17, 24, 39, 0.06)',
        borderWidth: 2,
        borderDash: [4, 4],
        pointRadius: 3,
        pointHoverRadius: 5,
        pointBackgroundColor: isDark ? '#141D17' : '#FFFFFF',
        pointBorderColor: isDark ? '#E5E7EB' : '#111827',
        pointBorderWidth: 2,
        tension: 0.35,
        fill: false,
      },
    ],
  };

  const options: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index',
      intersect: false,
    },
    plugins: {
      legend: {
        position: 'top',
        align: 'end',
        labels: {
          usePointStyle: true,
          boxWidth: 8,
          font: {
            family: 'Plus Jakarta Sans, sans-serif',
            size: 12,
            weight: 600,
          },
          color: tickColor,
        },
      },
      tooltip: {
        backgroundColor: '#111827',
        padding: 10,
        cornerRadius: 10,
        titleFont: { family: 'Plus Jakarta Sans, sans-serif', size: 12, weight: 600 },
        bodyFont: { family: 'Poppins, sans-serif', size: 12 },
        callbacks: {
          label: (ctx) => `${ctx.dataset.label}: ${formatIDR(Number(ctx.parsed.y || 0))}`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: {
          color: tickColor,
          font: { family: 'Plus Jakarta Sans, sans-serif', size: 11 },
        },
      },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: gridColor },
        ticks: {
          color: tickColor,
          font: { family: 'Poppins, sans-serif', size: 11 },
          callback: (val) => formatIDRCompact(Number(val)),
        },
      },
    },
  };

  return (
    <div className={heightClass}>
      <Line data={chartData} options={options} />
    </div>
  );
};

interface CashflowBarChartProps {
  labels: string[];
  incomeSeries: number[];
  expenseSeries: number[];
  heightClass?: string;
}

export const CashflowBarChart: React.FC<CashflowBarChartProps> = ({
  labels,
  incomeSeries,
  expenseSeries,
  heightClass = 'h-64',
}) => {
  const { theme, t } = usePreferences();
  const isDark = theme === 'dark';
  const tickColor = isDark ? '#9CA3AF' : '#6B7280';
  const gridColor = isDark ? '#233228' : '#E9ECEF';

  const chartData = {
    labels,
    datasets: [
      {
        label: t('Pemasukan', 'Income'),
        data: incomeSeries,
        backgroundColor: '#22C55E',
        borderRadius: 6,
        barPercentage: 0.65,
      },
      {
        label: t('Pengeluaran', 'Expense'),
        data: expenseSeries,
        backgroundColor: isDark ? '#E5E7EB' : '#111827',
        borderRadius: 6,
        barPercentage: 0.65,
      },
    ],
  };

  const options: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
        align: 'end',
        labels: {
          usePointStyle: true,
          boxWidth: 8,
          font: { family: 'Plus Jakarta Sans, sans-serif', size: 12, weight: 600 },
          color: tickColor,
        },
      },
      tooltip: {
        backgroundColor: '#111827',
        padding: 10,
        cornerRadius: 10,
        bodyFont: { family: 'Poppins, sans-serif', size: 12 },
        callbacks: {
          label: (ctx) => `${ctx.dataset.label}: ${formatIDR(Number(ctx.parsed.y || 0))}`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: {
          color: tickColor,
          font: { family: 'Plus Jakarta Sans, sans-serif', size: 11 },
        },
      },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: gridColor },
        ticks: {
          color: tickColor,
          font: { family: 'Poppins, sans-serif', size: 11 },
          callback: (val) => formatIDRCompact(Number(val)),
        },
      },
    },
  };

  return (
    <div className={heightClass}>
      <Bar data={chartData} options={options} />
    </div>
  );
};
