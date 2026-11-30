import React from 'react';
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
  const tickColor = isDark ? '#94A3B8' : '#5D677B';
  const gridColor = isDark ? '#243241' : '#E8EBF2';

  const chartData = {
    labels,
    datasets: [
      {
        label: t('Omzet Penjualan', 'Sales Revenue'),
        data: revenueSeries,
        borderColor: isDark ? '#22C55E' : '#15803D',
        backgroundColor: isDark ? 'rgba(34, 197, 94, 0.16)' : 'rgba(21, 128, 61, 0.12)',
        borderWidth: 2.5,
        pointRadius: 3.5,
        pointHoverRadius: 6,
        pointBackgroundColor: isDark ? '#131B24' : '#FFFFFF',
        pointBorderColor: isDark ? '#22C55E' : '#15803D',
        pointBorderWidth: 2,
        tension: 0.3,
        fill: true,
      },
      {
        label: t('Keuntungan Kotor', 'Gross Profit'),
        data: profitSeries,
        borderColor: isDark ? '#FBBF24' : '#D97706',
        backgroundColor: 'rgba(217, 119, 6, 0.08)',
        borderWidth: 2,
        borderDash: [4, 4],
        pointRadius: 3,
        pointHoverRadius: 5,
        pointBackgroundColor: isDark ? '#131B24' : '#FFFFFF',
        pointBorderColor: isDark ? '#FBBF24' : '#D97706',
        pointBorderWidth: 2,
        tension: 0.3,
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
        backgroundColor: isDark ? '#19232F' : '#0F3D2E',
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
  const tickColor = isDark ? '#94A3B8' : '#5D677B';
  const gridColor = isDark ? '#243241' : '#E8EBF2';

  const chartData = {
    labels,
    datasets: [
      {
        label: t('Pemasukan', 'Income'),
        data: incomeSeries,
        backgroundColor: isDark ? '#22C55E' : '#16A36A',
        borderRadius: 6,
        barPercentage: 0.65,
      },
      {
        label: t('Pengeluaran', 'Expense'),
        data: expenseSeries,
        backgroundColor: isDark ? '#F87171' : '#EF5350',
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
        backgroundColor: isDark ? '#19232F' : '#0F3D2E',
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
