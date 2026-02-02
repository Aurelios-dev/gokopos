import React, { useState } from 'react';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { 
  Clock, 
  CheckCircle, 
  User, 
  MapPin, 
  MessageSquare,
  Printer,
  ChevronDown,
  ChevronUp,
  X
} from 'lucide-react';
import { ordersAPI, smsAPI, printerAPI } from '../services/api';
import toast from 'react-hot-toast';

const OrderCard = ({ order, onStatusChange }) => {
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const customer = order?.customer || {};
  const orderId = order?.orderId || '—';
  const platform = order?.platform || 'unknown';
  const status = order?.status || 'pending';
  const total = typeof order?.total === 'number' ? order.total : 0;

  const getPlatformStyle = (p) => {
    switch (p) {
      case 'yemeksepeti': return 'bg-red-500/20 text-red-400 border-red-500/30';
      case 'getir': return 'bg-purple-500/20 text-purple-400 border-purple-500/30';
      case 'trendyol': return 'bg-orange-500/20 text-orange-400 border-orange-500/30';
      default: return 'bg-slate-500/20 text-slate-400 border-slate-500/30';
    }
  };

  const handleCallCourier = async () => {
    if (loading) return;
    setLoading(true);
    try {
      await ordersAPI.callCourier(order._id);
      toast.success('Kurye çağırıldı');
      onStatusChange?.();
    } catch (error) {
      toast.error(error.message || 'İşlem başarısız');
    } finally {
      setLoading(false);
    }
  };

  const handleMarkDelivered = async () => {
    if (loading) return;
    setLoading(true);
    try {
      await ordersAPI.markDelivered(order._id);
      toast.success('Teslim edildi olarak işaretlendi');
      onStatusChange?.();
    } catch (error) {
      toast.error(error.message || 'İşlem başarısız');
    } finally {
      setLoading(false);
    }
  };

  const getStatusStyle = (s) => {
    switch (s) {
      case 'pending': return 'bg-amber-500/20 text-amber-400';
      case 'preparing': return 'bg-blue-500/20 text-blue-400';
      case 'ready': return 'bg-emerald-500/20 text-emerald-400';
      case 'picked_up': return 'bg-indigo-500/20 text-indigo-400';
      case 'delivered': return 'bg-slate-500/20 text-slate-400';
      case 'cancelled': return 'bg-red-500/20 text-red-400';
      default: return 'bg-slate-500/20 text-slate-400';
    }
  };

  const getStatusText = (s) => {
    switch (s) {
      case 'pending': return 'Bekleyen';
      case 'preparing': return 'Hazırlanıyor';
      case 'ready': return 'Hazır';
      case 'picked_up': return 'Yolda';
      case 'delivered': return 'Teslim Edildi';
      case 'cancelled': return 'İptal';
      default: return s;
    }
  };

  const getOrderTime = () => {
    if (!order?.orderTime) return '—';
    try {
      return format(new Date(order.orderTime), 'HH:mm', { locale: tr });
    } catch {
      return '—';
    }
  };

  const getWaitTime = () => {
    if (!order?.orderTime) return null;
    try {
      const diff = Math.round((new Date() - new Date(order.orderTime)) / 60000);
      return diff;
    } catch {
      return null;
    }
  };

  const handleMarkReady = async () => {
    if (loading) return;
    setLoading(true);
    try {
      await ordersAPI.markOrderReady(order._id);
      toast.success('Sipariş hazır olarak işaretlendi');
      onStatusChange?.();
    } catch (error) {
      toast.error(error.message || 'İşlem başarısız');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async () => {
    const reason = prompt('İptal sebebi:');
    if (!reason) return;
    setLoading(true);
    try {
      await ordersAPI.cancelOrder(order._id, reason);
      toast.success('Sipariş iptal edildi');
      onStatusChange?.();
    } catch (error) {
      toast.error(error.message || 'İptal başarısız');
    } finally {
      setLoading(false);
    }
  };

  const handleSMS = async () => {
    setLoading(true);
    try {
      await smsAPI.sendReadyNotification(order._id);
      toast.success('SMS gönderildi');
    } catch (error) {
      toast.error(error.message || 'SMS gönderilemedi');
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = async () => {
    setLoading(true);
    try {
      await printerAPI.printOrder(order._id);
      toast.success('Yazdırıldı');
    } catch (error) {
      toast.error(error.message || 'Yazdırma başarısız');
    } finally {
      setLoading(false);
    }
  };

  const waitTime = getWaitTime();

  return (
    <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden hover:border-slate-600 transition-colors">
      {/* Main Row */}
      <div className="p-4">
        <div className="flex items-center justify-between">
          {/* Left: Platform & Order Info */}
          <div className="flex items-center gap-4">
            <div className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${getPlatformStyle(platform)}`}>
              {platform === 'yemeksepeti' ? 'YS' : platform === 'getir' ? 'GETİR' : 'TY'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-white">{orderId}</span>
                <span className="text-slate-500 text-sm">{getOrderTime()}</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-slate-400">
                <User className="w-3.5 h-3.5" />
                <span>{customer.name || 'Bilinmeyen'}</span>
              </div>
            </div>
          </div>

          {/* Center: Status & Wait Time */}
          <div className="flex items-center gap-4">
            {waitTime !== null && (
              <div className={`flex items-center gap-1.5 text-sm ${waitTime > 30 ? 'text-red-400' : 'text-slate-400'}`}>
                <Clock className="w-4 h-4" />
                <span>{waitTime} dk</span>
              </div>
            )}
            <div className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 ${getStatusStyle(status)}`}>
              <CheckCircle className="w-3.5 h-3.5" />
              {getStatusText(status)}
            </div>
          </div>

          {/* Right: Price & Actions */}
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-lg font-bold text-white">₺{total.toFixed(2)}</div>
              <div className="text-xs text-slate-500">{order.items?.length || 0} ürün</div>
            </div>

            <div className="flex items-center gap-2">
              {(status === 'pending' || status === 'preparing') && (
                <button
                  onClick={handleMarkReady}
                  disabled={loading}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors disabled:opacity-50"
                >
                  {status === 'pending' ? 'Onayla' : 'Hazır'}
                </button>
              )}

              {status === 'ready' && (
                <>
                  <button
                    onClick={handleCallCourier}
                    disabled={loading}
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors disabled:opacity-50"
                  >
                    Kurye Çağır
                  </button>

                  <button
                    onClick={handleSMS}
                    disabled={loading}
                    className="p-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                  </button>
                </>
              )}

              {status === 'picked_up' && (
                <button
                  onClick={handleMarkDelivered}
                  disabled={loading}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors disabled:opacity-50"
                >
                  Teslim Edildi
                </button>
              )}

              <button
                onClick={handlePrint}
                disabled={loading}
                className="p-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 transition-colors"
              >
                <Printer className="w-4 h-4" />
              </button>

              {status !== 'delivered' && status !== 'cancelled' && (
                <button
                  onClick={handleCancel}
                  disabled={loading}
                  className="p-2 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-red-400 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              <button
                onClick={() => setExpanded(!expanded)}
                className="p-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 transition-colors"
              >
                {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Expanded Details */}
      {expanded && (
        <div className="px-4 pb-4 border-t border-slate-700 pt-4">
          <div className="grid grid-cols-3 gap-6">
            {/* Customer Info */}
            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2">Müşteri</h4>
              <div className="space-y-1.5 text-sm">
                <div className="flex items-center gap-2 text-slate-300">
                  <User className="w-4 h-4 text-slate-500" />
                  {customer.name || 'Bilinmeyen'}
                </div>
                <div className="flex items-start gap-2 text-slate-400">
                  <MapPin className="w-4 h-4 text-slate-500 mt-0.5" />
                  <span className="line-clamp-2">{customer.address || 'Adres yok'}</span>
                </div>
              </div>
            </div>

            {/* Order Items */}
            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2">Ürünler</h4>
              <div className="space-y-1 text-sm">
                {order.items?.slice(0, 4).map((item, i) => (
                  <div key={i} className="flex justify-between text-slate-300">
                    <span>{item.quantity}x {item.name}</span>
                    <span className="text-slate-500">₺{(item.price * item.quantity).toFixed(2)}</span>
                  </div>
                ))}
                {order.items?.length > 4 && (
                  <div className="text-slate-500 text-xs">+{order.items.length - 4} ürün daha</div>
                )}
              </div>
            </div>

            {/* Order Info */}
            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2">Bilgiler</h4>
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Ödeme</span>
                  <span className="text-slate-300">
                    {order.paymentMethod === 'cash' ? 'Nakit' : order.paymentMethod === 'credit_card' ? 'Kart' : 'Online'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Teslimat</span>
                  <span className="text-slate-300">
                    {order.deliveryType === 'delivery' ? 'Kurye' : 'Gel-Al'}
                  </span>
                </div>
                {order.notes && (
                  <div className="mt-2 p-2 rounded bg-slate-700/50 text-slate-400 text-xs">
                    {order.notes}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrderCard;
