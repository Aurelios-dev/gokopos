import React, { useEffect, useRef, useState } from 'react';
import { useQuery } from 'react-query';
import { 
  Search, 
  Filter, 
  Download, 
  RefreshCw,
  ChevronDown,
  Package,
  Clock,
  CheckCircle,
  XCircle
} from 'lucide-react';
import { ordersAPI } from '../services/api';
import OrderCard from '../components/OrderCard';

const Orders = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [platformFilter, setPlatformFilter] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const deliveredTimersRef = useRef(new Map());

  // Fetch orders with filters
  const { data: ordersData, isLoading, refetch } = useQuery(
    ['orders', { status: statusFilter, platform: platformFilter }],
    () => ordersAPI.getOrders({ 
      status: statusFilter || undefined,
      platform: platformFilter || undefined,
      limit: 100
    }),
    {
      refetchInterval: 15000, // Refresh every 15 seconds
    }
  );

  const orders = ordersData?.data || [];

  useEffect(() => {
    const timers = deliveredTimersRef.current;
    const keepIds = new Set();

    for (const order of orders) {
      if (order?.status !== 'delivered') continue;
      if (!order?.deliveredTime) continue;

      const deliveredAt = new Date(order.deliveredTime).getTime();
      if (Number.isNaN(deliveredAt)) continue;

      const dueInMs = 20000 - (Date.now() - deliveredAt);
      if (dueInMs <= 0) continue;

      keepIds.add(order._id);
      if (!timers.has(order._id)) {
        timers.set(
          order._id,
          setTimeout(() => {
            timers.delete(order._id);
            refetch();
          }, dueInMs)
        );
      }
    }

    for (const [id, t] of timers.entries()) {
      if (!keepIds.has(id)) {
        clearTimeout(t);
        timers.delete(id);
      }
    }

    return () => {
      for (const t of timers.values()) {
        clearTimeout(t);
      }
      timers.clear();
    };
  }, [orders, refetch]);

  // Filter orders based on search term
  const filteredOrders = orders.filter(order => {
    if (order?.status === 'delivered' && order?.deliveredTime) {
      const deliveredAt = new Date(order.deliveredTime).getTime();
      if (!Number.isNaN(deliveredAt) && Date.now() - deliveredAt >= 20000) {
        return false;
      }
    }

    if (!searchTerm) return true;
    
    const searchLower = searchTerm.toLowerCase();
    return (
      order.orderId?.toLowerCase().includes(searchLower) ||
      order.customer?.name?.toLowerCase().includes(searchLower) ||
      order.customer?.phone?.toLowerCase().includes(searchLower) ||
      order.restaurant?.name?.toLowerCase().includes(searchLower)
    );
  });

  const statusOptions = [
    { value: '', label: 'Tüm Durumlar' },
    { value: 'pending', label: 'Bekleyen', icon: Clock },
    { value: 'preparing', label: 'Hazırlanıyor', icon: Package },
    { value: 'ready', label: 'Hazır', icon: CheckCircle },
    { value: 'delivered', label: 'Teslim Edildi', icon: CheckCircle },
    { value: 'cancelled', label: 'İptal Edildi', icon: XCircle },
  ];

  const platformOptions = [
    { value: '', label: 'Tüm Platformlar' },
    { value: 'yemeksepeti', label: 'YemekSepeti 🍽️' },
    { value: 'getir', label: 'Getir 🚀' },
    { value: 'trendyol', label: 'Trendyol 🛒' },
  ];

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending': return 'status-pending';
      case 'preparing': return 'status-preparing';
      case 'ready': return 'status-ready';
      case 'delivered': return 'status-delivered';
      case 'cancelled': return 'status-cancelled';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getPlatformColor = (platform) => {
    switch (platform) {
      case 'yemeksepeti': return 'platform-yemeksepeti';
      case 'getir': return 'platform-getir';
      case 'trendyol': return 'platform-trendyol';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const handleExport = () => {
    // Export functionality would be implemented here
    console.log('Exporting orders...');
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Siparişler</h1>
          <p className="text-slate-400">Tüm siparişleri görüntüle ve yönet</p>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={handleExport}
            className="btn-secondary"
          >
            <Download className="w-4 h-4 mr-2" />
            Dışa Aktar
          </button>
          <button
            onClick={() => refetch()}
            className="btn-secondary"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Yenile
          </button>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6">
        <div className="flex flex-col sm:flex-row gap-4">
          {/* Search */}
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
              <input
                type="text"
                placeholder="Sipariş no, müşteri, telefon ara..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="form-input pl-10"
              />
            </div>
          </div>

          {/* Filter Toggle */}
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="btn-secondary"
          >
            <Filter className="w-4 h-4 mr-2" />
            Filtreler
            <ChevronDown className={`w-4 h-4 ml-2 transform transition-transform ${showFilters ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {/* Filters */}
        {showFilters && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="form-label">Durum</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="form-input"
              >
                {statusOptions.map(option => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label">Platform</label>
              <select
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value)}
                className="form-input"
              >
                {platformOptions.map(option => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Results Summary */}
      <div className="bg-white rounded-lg shadow p-4">
        <div className="flex items-center justify-between">
          <div className="text-sm text-gray-600">
            <span className="font-medium">{filteredOrders.length}</span> sipariş bulundu
            {searchTerm && ` "${searchTerm}" için`}
            {(statusFilter || platformFilter) && ' (filtrelenmiş)'}
          </div>
          
          {/* Active Filters */}
          <div className="flex items-center space-x-2">
            {statusFilter && (
              <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium border ${getStatusColor(statusFilter)}`}>
                {statusOptions.find(opt => opt.value === statusFilter)?.label}
                <button
                  onClick={() => setStatusFilter('')}
                  className="ml-1 hover:text-gray-900"
                >
                  ×
                </button>
              </span>
            )}
            {platformFilter && (
              <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium border ${getPlatformColor(platformFilter)}`}>
                {platformOptions.find(opt => opt.value === platformFilter)?.label}
                <button
                  onClick={() => setPlatformFilter('')}
                  className="ml-1 hover:text-gray-900"
                >
                  ×
                </button>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Orders List */}
      <div className="space-y-4">
        {filteredOrders.length === 0 ? (
          <div className="bg-white rounded-lg shadow p-12 text-center">
            <Package className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">Sipariş bulunamadı</h3>
            <p className="text-gray-500">
              {searchTerm || statusFilter || platformFilter
                ? 'Filtreleri değiştirmeyi veya arama terimini temizlemeyi deneyin.'
                : 'Henüz sipariş bulunmuyor.'}
            </p>
          </div>
        ) : (
          filteredOrders.map((order) => (
            <OrderCard
              key={order._id}
              order={order}
              onStatusChange={() => refetch()}
            />
          ))
        )}
      </div>
    </div>
  );
};

export default Orders;
