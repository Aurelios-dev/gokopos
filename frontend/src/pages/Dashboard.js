import React, { useState, useEffect } from 'react';
import { useQuery } from 'react-query';
import { 
  Package, 
  Clock, 
  CheckCircle, 
  TrendingUp,
  RefreshCw,
  Search,
  ChevronRight,
  Zap
} from 'lucide-react';
import { ordersAPI } from '../services/api';
import { useSocket } from '../contexts/SocketContext';
import OrderCard from '../components/OrderCard';
import { useNavigate } from 'react-router-dom';

const Dashboard = () => {
  const { socket, extensionStatus } = useSocket();
  const navigate = useNavigate();
  const [newOrders, setNewOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [platformFilter, setPlatformFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const { data: stats, isLoading: statsLoading } = useQuery(
    'todayStats',
    ordersAPI.getTodayStats,
    { refetchInterval: 30000 }
  );

  const { data: ordersData, isLoading: ordersLoading, refetch: refetchOrders } = useQuery(
    'activeOrders',
    () => ordersAPI.getOrders({ limit: 20 }),
    { refetchInterval: 10000 }
  );

  useEffect(() => {
    if (socket) {
      socket.on('new_order', (order) => {
        setNewOrders(prev => [order, ...prev].slice(0, 5));
        refetchOrders();
      });
      return () => socket.off('new_order');
    }
  }, [socket, refetchOrders]);

  const statsData = stats?.data || {};
  const orders = ordersData?.data || [];

  const filteredOrders = orders.filter((o) => {
    const statusOk = !statusFilter || o.status === statusFilter;
    const platformOk = !platformFilter || o.platform === platformFilter;
    const searchOk = !searchTerm ||
      String(o.orderId || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      String(o.customer?.name || '').toLowerCase().includes(searchTerm.toLowerCase());
    return statusOk && platformOk && searchOk;
  });

  if (statsLoading || ordersLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-500 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="w-full p-4 text-slate-100">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-slate-400 text-sm">Bugünün özeti</p>
        </div>
        <div className="flex items-center gap-3">
          {/* Extension Status */}
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium ${
            extensionStatus?.connected 
              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
              : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
          }`}>
            <span className={`w-2 h-2 rounded-full ${extensionStatus?.connected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`}></span>
            {extensionStatus?.connected ? 'Extension Bağlı' : 'Bekleniyor'}
          </div>
          <button 
            onClick={() => refetchOrders()}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 transition-colors"
          >
            <RefreshCw className="w-4 h-4 text-slate-400" />
          </button>
        </div>
      </div>

      {/* New Order Alert */}
      {newOrders.length > 0 && (
        <div className="mb-4 flex items-center justify-between px-4 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-500/20">
          <div className="flex items-center gap-3">
            <Zap className="w-5 h-5" />
            <span className="font-medium">{newOrders.length} yeni sipariş geldi!</span>
          </div>
          <button onClick={() => setNewOrders([])} className="text-white/70 hover:text-white">✕</button>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <div className="bg-slate-900 rounded-2xl p-5 border border-slate-800">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-emerald-400" />
            </div>
          </div>
          <div className="text-2xl font-bold mb-1">₺{(statsData.totalRevenue || 0).toLocaleString('tr-TR')}</div>
          <div className="text-slate-500 text-sm">Günlük Ciro</div>
        </div>

        <div className="bg-slate-900 rounded-2xl p-5 border border-slate-800">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center">
              <Clock className="w-5 h-5 text-amber-400" />
            </div>
          </div>
          <div className="text-2xl font-bold mb-1">{statsData.activeOrders || 0}</div>
          <div className="text-slate-500 text-sm">Aktif Sipariş</div>
        </div>

        <div className="bg-slate-900 rounded-2xl p-5 border border-slate-800">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center">
              <CheckCircle className="w-5 h-5 text-blue-400" />
            </div>
          </div>
          <div className="text-2xl font-bold mb-1">{statsData.completedOrders || 0}</div>
          <div className="text-slate-500 text-sm">Tamamlanan</div>
        </div>

        <div className="bg-slate-900 rounded-2xl p-5 border border-slate-800">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 flex items-center justify-center">
              <Package className="w-5 h-5 text-purple-400" />
            </div>
          </div>
          <div className="text-2xl font-bold mb-1">{statsData.totalOrders || 0}</div>
          <div className="text-slate-500 text-sm">Toplam Sipariş</div>
        </div>
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
        {/* Orders Section */}
        <div className="xl:col-span-3">
          <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden">
            {/* Filters Header */}
            <div className="p-4 border-b border-slate-800">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <h2 className="text-lg font-semibold">Siparişler</h2>
                  <div className="flex items-center gap-1 bg-slate-800 rounded-lg p-1">
                    {[
                      { key: '', label: 'Tümü' },
                      { key: 'pending', label: 'Bekleyen' },
                      { key: 'preparing', label: 'Hazırlanıyor' },
                      { key: 'ready', label: 'Hazır' },
                    ].map((s) => (
                      <button
                        key={s.key}
                        onClick={() => setStatusFilter(s.key)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                          statusFilter === s.key
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1 bg-slate-800 rounded-lg p-1">
                    {[
                      { key: '', label: 'Tümü' },
                      { key: 'yemeksepeti', label: 'YS', color: 'text-red-400' },
                      { key: 'getir', label: 'Getir', color: 'text-purple-400' },
                      { key: 'trendyol', label: 'TY', color: 'text-orange-400' },
                    ].map((p) => (
                      <button
                        key={p.key}
                        onClick={() => setPlatformFilter(p.key)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                          platformFilter === p.key
                            ? 'bg-slate-700 text-white'
                            : `${p.color || 'text-slate-400'} hover:text-white`
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Sipariş ara..."
                      className="w-48 bg-slate-800 border-0 rounded-lg pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Orders List */}
            <div className="p-4">
              {filteredOrders.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-slate-500">
                  <Package className="w-12 h-12 mb-4 opacity-50" />
                  <p className="text-lg font-medium mb-2">Sipariş bulunamadı</p>
                  <p className="text-sm">Yeni siparişler geldiğinde burada görünecek</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredOrders.map((order) => (
                    <OrderCard
                      key={order._id}
                      order={order}
                      onStatusChange={() => refetchOrders()}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Sidebar */}
        <div className="space-y-4">
          {/* Platform Stats */}
          <div className="bg-slate-900 rounded-2xl border border-slate-800 p-4">
            <h3 className="text-sm font-semibold text-slate-400 mb-4">Platform Dağılımı</h3>
            <div className="space-y-3">
              {statsData.platformStats?.length ? (
                statsData.platformStats.map((platform) => (
                  <div key={platform._id} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold ${
                        platform._id === 'yemeksepeti' ? 'bg-red-500/20 text-red-400' :
                        platform._id === 'getir' ? 'bg-purple-500/20 text-purple-400' :
                        'bg-orange-500/20 text-orange-400'
                      }`}>
                        {String(platform._id).slice(0, 2).toUpperCase()}
                      </div>
                      <span className="text-sm capitalize">{platform._id}</span>
                    </div>
                    <span className="text-lg font-bold">{platform.count}</span>
                  </div>
                ))
              ) : (
                <p className="text-slate-500 text-sm">Henüz veri yok</p>
              )}
            </div>
          </div>

          {/* Quick Actions */}
          <div className="bg-slate-900 rounded-2xl border border-slate-800 p-4">
            <h3 className="text-sm font-semibold text-slate-400 mb-4">Hızlı Erişim</h3>
            <div className="space-y-2">
              {[
                { label: 'İstatistikler', path: '/statistics', icon: TrendingUp },
                { label: 'Ayarlar', path: '/settings', icon: Clock },
              ].map((item) => (
                <button
                  key={item.path}
                  onClick={() => navigate(item.path)}
                  className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-800 hover:bg-slate-700 transition-colors group"
                >
                  <div className="flex items-center gap-3">
                    <item.icon className="w-4 h-4 text-slate-400" />
                    <span className="text-sm font-medium">{item.label}</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white transition-colors" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
