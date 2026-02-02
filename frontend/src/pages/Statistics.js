import React, { useState } from 'react';
import { useQuery } from 'react-query';
import { format, subDays } from 'date-fns';
import { tr } from 'date-fns/locale';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  Download,
  DollarSign,
  Package,
  Users,
  Clock
} from 'lucide-react';

import { ordersAPI } from '../services/api';

const Statistics = () => {
  const [dateRange, setDateRange] = useState('7d'); // 7d, 30d, 90d, custom
  const [customDateRange, setCustomDateRange] = useState({
    start: format(subDays(new Date(), 7), 'yyyy-MM-dd'),
    end: format(new Date(), 'yyyy-MM-dd')
  });

  const { data: stats, isLoading } = useQuery(
    ['statistics', dateRange, customDateRange],
    () => {
      const end = dateRange === 'custom' ? customDateRange.end : format(new Date(), 'yyyy-MM-dd');
      const start =
        dateRange === 'custom'
          ? customDateRange.start
          : dateRange === '30d'
          ? format(subDays(new Date(), 30), 'yyyy-MM-dd')
          : dateRange === '90d'
          ? format(subDays(new Date(), 90), 'yyyy-MM-dd')
          : format(subDays(new Date(), 7), 'yyyy-MM-dd');

      return ordersAPI.getRangeStats({ start, end });
    },
    { refetchInterval: 60000 }
  );

  const statsData = stats?.data || {};

  const platformTotalCount = (statsData.platformStats || []).reduce((sum, p) => sum + (p?.value || 0), 0);

  const summaryCards = [
    {
      title: 'Toplam Sipariş',
      value: statsData.summary?.totalOrders || 0,
      change: statsData.summary?.growth?.orders || 0,
      icon: Package,
      color: 'blue'
    },
    {
      title: 'Toplam Ciro',
      value: `₺${(statsData.summary?.totalRevenue || 0).toLocaleString('tr-TR')}`,
      change: statsData.summary?.growth?.revenue || 0,
      icon: DollarSign,
      color: 'green'
    },
    {
      title: 'Ortalama Sipariş',
      value: `₺${(statsData.summary?.avgOrderValue || 0).toFixed(2)}`,
      change: statsData.summary?.growth?.avgOrderValue || 0,
      icon: Users,
      color: 'purple'
    },
    {
      title: 'Hazırlama Süresi',
      value: `${(statsData.summary?.avgPreparationTime || 0).toFixed(1)} dk`,
      change: statsData.summary?.growth?.preparationTime || 0,
      icon: Clock,
      color: 'yellow'
    }
  ];

  const getSummaryIconWrapClass = (color) => {
    switch (color) {
      case 'blue':
        return 'bg-blue-500/20 text-blue-300';
      case 'green':
        return 'bg-emerald-500/20 text-emerald-300';
      case 'purple':
        return 'bg-purple-500/20 text-purple-300';
      case 'yellow':
        return 'bg-amber-500/20 text-amber-300';
      default:
        return 'bg-slate-800 text-slate-200';
    }
  };

  const dateRanges = [
    { value: '7d', label: 'Son 7 Gün' },
    { value: '30d', label: 'Son 30 Gün' },
    { value: '90d', label: 'Son 90 Gün' },
    { value: 'custom', label: 'Özel Aralık' },
  ];

  const formatCurrency = (value) => `₺${value.toLocaleString('tr-TR')}`;

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-slate-900 p-3 border border-slate-800 rounded-lg shadow-lg">
          <p className="text-sm font-medium text-white">{label}</p>
          {payload.map((entry, index) => (
            <p key={index} className="text-sm" style={{ color: entry.color }}>
              {entry.name}: {entry.name === 'revenue' ? formatCurrency(entry.value) : entry.value}
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">İstatistikler</h1>
          <p className="text-slate-400">Restoran performans analizi</p>
        </div>
        
        <div className="flex items-center space-x-3">
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="form-input"
          >
            {dateRanges.map(range => (
              <option key={range.value} value={range.value}>
                {range.label}
              </option>
            ))}
          </select>
          
          <button className="btn-secondary">
            <Download className="w-4 h-4 mr-2" />
            Dışa Aktar
          </button>
        </div>
      </div>

      {/* Custom Date Range */}
      {dateRange === 'custom' && (
        <div className="bg-slate-900 rounded-2xl border border-slate-800 p-4">
          <div className="flex items-center space-x-4">
            <div>
              <label className="form-label">Başlangıç</label>
              <input
                type="date"
                value={customDateRange.start}
                onChange={(e) => setCustomDateRange(prev => ({ ...prev, start: e.target.value }))}
                className="form-input"
              />
            </div>
            <div>
              <label className="form-label">Bitiş</label>
              <input
                type="date"
                value={customDateRange.end}
                onChange={(e) => setCustomDateRange(prev => ({ ...prev, end: e.target.value }))}
                className="form-input"
              />
            </div>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {summaryCards.map((card, index) => {
          const Icon = card.icon;
          return (
            <div key={index} className="bg-slate-900 rounded-2xl border border-slate-800 p-5">
              <div className="flex items-center">
                <div className={`flex-shrink-0 p-3 rounded-xl ${getSummaryIconWrapClass(card.color)}`}>
                  <Icon className="w-6 h-6" />
                </div>
                <div className="ml-5 w-0 flex-1">
                  <dl>
                    <dt className="text-sm font-medium text-slate-400 truncate">
                      {card.title}
                    </dt>
                    <dd className="flex items-baseline">
                      <div className="text-2xl font-semibold text-white">
                        {card.value}
                      </div>
                      <div className={`
                        ml-2 flex items-baseline text-sm font-semibold
                        ${card.change >= 0 ? 'text-emerald-400' : 'text-red-400'}
                      `}>
                        {card.change >= 0 ? (
                          <TrendingUp className="self-center flex-shrink-0 w-4 h-4" />
                        ) : (
                          <TrendingDown className="self-center flex-shrink-0 w-4 h-4" />
                        )}
                        <span className="sr-only">
                          {card.change >= 0 ? 'Increased' : 'Decreased'} by
                        </span>
                        {Math.abs(card.change)}%
                      </div>
                    </dd>
                  </dl>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily Orders & Revenue */}
        <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6">
          <h3 className="text-lg font-medium text-white mb-4">Günlük Siparişler & Ciro</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={statsData.dailyData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis 
                dataKey="date" 
                tickFormatter={(value) => format(new Date(value), 'dd MMM', { locale: tr })}
              />
              <YAxis yAxisId="left" />
              <YAxis yAxisId="right" orientation="right" />
              <Tooltip content={<CustomTooltip />} />
              <Line 
                yAxisId="left"
                type="monotone" 
                dataKey="orders" 
                stroke="#3b82f6" 
                strokeWidth={2}
                name="Sipariş"
              />
              <Line 
                yAxisId="right"
                type="monotone" 
                dataKey="revenue" 
                stroke="#10b981" 
                strokeWidth={2}
                name="Ciro"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Platform Distribution */}
        <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6">
          <h3 className="text-lg font-medium text-white mb-4">Platform Dağılımı</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={statsData.platformStats}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                outerRadius={80}
                fill="#8884d8"
                dataKey="value"
              >
                {statsData.platformStats?.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
          
          {/* Platform Legend */}
          <div className="mt-4 space-y-2">
            {statsData.platformStats?.map((platform, index) => (
              <div key={index} className="flex items-center justify-between text-sm">
                <div className="flex items-center">
                  <div 
                    className="w-3 h-3 rounded-full mr-2" 
                    style={{ backgroundColor: platform.color }}
                  ></div>
                  <span className="font-medium text-white">{platform.name}</span>
                </div>
                <div className="text-right">
                  <div className="font-medium text-white">
                    {platformTotalCount ? Math.round((platform.value / platformTotalCount) * 100) : 0}%
                  </div>
                  <div className="text-slate-400">{formatCurrency(platform.revenue || 0)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Hourly Orders */}
        <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6">
          <h3 className="text-lg font-medium text-white mb-4">Saatlik Sipariş Dağılımı</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={statsData.hourlyData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="hour" />
              <YAxis />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="orders" fill="#3b82f6" name="Sipariş" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Performance Metrics */}
        <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6">
          <h3 className="text-lg font-medium text-white mb-4">Performans Metrikleri</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-slate-800/60 rounded-xl">
              <div>
                <div className="text-sm font-medium text-white">Ortalama Hazırlama Süresi</div>
                <div className="text-xs text-slate-400">Seçili aralık</div>
              </div>
              <div className="text-lg font-semibold text-white">
                {(statsData.summary?.avgPreparationTime || 0).toFixed(1)} dk
              </div>
            </div>
            
            <div className="flex items-center justify-between p-4 bg-slate-800/60 rounded-xl">
              <div>
                <div className="text-sm font-medium text-white">Ortalama Sipariş Değeri</div>
                <div className="text-xs text-slate-400">Seçili aralık</div>
              </div>
              <div className="text-lg font-semibold text-white">
                ₺{(statsData.summary?.avgOrderValue || 0).toFixed(2)}
              </div>
            </div>
            
            <div className="flex items-center justify-between p-4 bg-slate-800/60 rounded-xl">
              <div>
                <div className="text-sm font-medium text-white">Müşteri Memnuniyeti</div>
                <div className="text-xs text-slate-400">Yakında</div>
              </div>
              <div className="text-lg font-semibold text-slate-400">
                94.5%
              </div>
            </div>
            
            <div className="flex items-center justify-between p-4 bg-slate-800/60 rounded-xl">
              <div>
                <div className="text-sm font-medium text-white">İptal Oranı</div>
                <div className="text-xs text-slate-400">Yakında</div>
              </div>
              <div className="text-lg font-semibold text-slate-400">
                2.3%
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Statistics;
