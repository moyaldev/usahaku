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
  const chartData = {
    labels,
    datasets: [
      {
        label: 'Omzet Penjualan',
        data: revenueSeries,
        borderColor: '#15803D',
        backgroundColor: 'rgba(21, 128, 61, 0.12)',
        borderWidth: 2.5,
        pointRadius: 3.5,
        pointHoverRadius: 6,
        pointBackgroundColor: '#FFFFFF',
        pointBorderColor: '#15803D',
        pointBorderWidth: 2,
        tension: 0.3,
        fill: true,
      },
      {
        label: 'Keuntungan Kotor',
        data: profitSeries,
        borderColor: '#D97706',
        backgroundColor: 'rgba(217, 119, 6, 0.08)',
        borderWidth: 2,
        borderDash: [4, 4],
        pointRadius: 3,
        pointHoverRadius: 5,
        pointBackgroundColor: '#FFFFFF',
        pointBorderColor: '#D97706',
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
          color: '#5D677B',
        },
      },
      tooltip: {
        backgroundColor: '#0F3D2E',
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
          color: '#5D677B',
          font: { family: 'Plus Jakarta Sans, sans-serif', size: 11 },
        },
      },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: '#E8EBF2' },
        ticks: {
          color: '#5D677B',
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
  const chartData = {
    labels,
    datasets: [
      {
        label: 'Pemasukan',
        data: incomeSeries,
        backgroundColor: '#16A36A',
        borderRadius: 6,
        barPercentage: 0.65,
      },
      {
        label: 'Pengeluaran',
        data: expenseSeries,
        backgroundColor: '#EF5350',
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
          color: '#5D677B',
        },
      },
      tooltip: {
        backgroundColor: '#0F3D2E',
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
          color: '#5D677B',
          font: { family: 'Plus Jakarta Sans, sans-serif', size: 11 },
        },
      },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: '#E8EBF2' },
        ticks: {
          color: '#5D677B',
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
