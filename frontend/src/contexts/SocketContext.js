import React, { createContext, useContext, useEffect, useState } from 'react';
import io from 'socket.io-client';
import toast from 'react-hot-toast';

const SocketContext = createContext();

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [extensionStatus, setExtensionStatus] = useState({
    connected: false,
    lastPing: null,
    platform: null,
    queueLength: 0
  });

  useEffect(() => {
    const serverUrl =
      process.env.REACT_APP_SERVER_URL ||
      (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5000');

    const newSocket = io(serverUrl, {
      transports: ['websocket', 'polling'],
      timeout: 20000,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 5,
      maxHttpBufferSize: 1e8
    });

    newSocket.on('connect', () => {
      console.log('Connected to server');
      setConnected(true);
      toast.success('Sunucuya bağlandı');
      
      // Join dashboard room
      newSocket.emit('join_dashboard');
    });

    newSocket.on('disconnect', (reason) => {
      console.log('Disconnected from server:', reason);
      setConnected(false);
      toast.error('Sunucu bağlantısı kesildi');
    });

    newSocket.on('connect_error', (error) => {
      console.error('Connection error:', error);
      toast.error('Sunucuya bağlanılamadı');
    });

    // Real-time order events
    newSocket.on('new_order', (order) => {
      console.log('New order received:', order);
      toast.success(`Yeni sipariş: ${order.orderId}`, {
        duration: 5000,
        icon: '📦',
      });
    });

    newSocket.on('order_status_updated', (data) => {
      console.log('Order status updated:', data);
      toast(`${data.orderId} durumu güncellendi: ${data.newStatus}`, {
        icon: '🔄',
      });
    });

    newSocket.on('order_ready', (order) => {
      console.log('Order ready:', order);
      toast.success(`${order.orderId} hazırlandı!`, {
        duration: 4000,
        icon: '✅',
      });
    });

    newSocket.on('order_cancelled', (order) => {
      console.log('Order cancelled:', order);
      toast.error(`${order.orderId} iptal edildi`, {
        duration: 4000,
        icon: '❌',
      });
    });

    newSocket.on('voice_command_processed', (data) => {
      console.log('Voice command processed:', data);
      if (data.result.success) {
        toast.success(`Sesli komut: ${data.result.message}`, {
          icon: '🎤',
        });
      } else {
        toast.error(`Sesli komut: ${data.result.message}`, {
          icon: '🎤',
        });
      }
    });

    // Extension status updates
    newSocket.on('extension_status', (status) => {
      setExtensionStatus(status);
    });

    setSocket(newSocket);

    return () => {
      newSocket.close();
    };
  }, []);

  const value = {
    socket,
    connected,
    extensionStatus,
    setExtensionStatus
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
};
