import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

// Create axios instance with default configuration
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor
api.interceptors.request.use(
  (config) => {
    console.log(`API Request: ${config.method?.toUpperCase()} ${config.url}`);
    return config;
  },
  (error) => {
    console.error('API Request Error:', error);
    return Promise.reject(error);
  }
);

// Response interceptor
api.interceptors.response.use(
  (response) => {
    console.log(`API Response: ${response.status} ${response.config.url}`);
    return response.data;
  },
  (error) => {
    console.error('API Response Error:', error);
    
    if (error.response) {
      // Server responded with error status
      const { status, data } = error.response;
      
      switch (status) {
        case 401:
          // Unauthorized - handle token refresh or logout
          console.error('Unauthorized access');
          break;
        case 403:
          console.error('Forbidden access');
          break;
        case 404:
          console.error('Resource not found');
          break;
        case 500:
          console.error('Server error');
          break;
        default:
          console.error(`HTTP Error ${status}: ${data?.message || 'Unknown error'}`);
      }
      
      return Promise.reject(data || error);
    } else if (error.request) {
      // Request was made but no response received
      console.error('Network Error - No response received');
      return Promise.reject({ message: 'Network error. Please check your connection.' });
    } else {
      // Something else happened
      console.error('Error:', error.message);
      return Promise.reject({ message: error.message || 'An unexpected error occurred' });
    }
  }
);

// Order API methods
export const ordersAPI = {
  // Get all orders with optional filters
  getOrders: (params = {}) => {
    return api.get('/orders', { params });
  },

  // Get order by ID
  getOrder: (id) => {
    return api.get(`/orders/${id}`);
  },

  // Create new order
  createOrder: (orderData) => {
    return api.post('/orders', orderData);
  },

  // Update order status
  updateOrderStatus: (id, status) => {
    return api.put(`/orders/${id}/status`, { status });
  },

  // Mark order as ready
  markOrderReady: (id) => {
    return api.post(`/orders/${id}/ready`);
  },

  // Cancel order
  cancelOrder: (id, reason) => {
    return api.post(`/orders/${id}/cancel`, { reason });
  },

  // Call courier
  callCourier: (id) => {
    return api.post(`/orders/${id}/call-courier`);
  },

  // Mark order as delivered
  markDelivered: (id) => {
    return api.post(`/orders/${id}/deliver`);
  },

  // Get today's statistics
  getTodayStats: () => {
    return api.get('/orders/stats/today');
  },

  // Get statistics for a date range
  getRangeStats: (params) => {
    return api.get('/orders/stats/range', { params });
  },

  // Development-only: seed test orders
  seedTestOrders: (count = 10) => {
    return api.post('/orders/dev/seed', { count });
  },

  // Get orders by platform
  getOrdersByPlatform: (platform, status) => {
    const params = status ? { status } : {};
    return api.get(`/orders/platform/${platform}`, { params });
  },
};

// Settings API methods
export const settingsAPI = {
  // Get all settings (optionally filtered by category)
  getAll: (category) => {
    const params = category ? { category } : {};
    return api.get('/settings', { params });
  },

  // Get a single setting by key
  get: (key) => {
    return api.get(`/settings/${key}`);
  },

  // Upsert a single setting
  set: (key, payload) => {
    return api.put(`/settings/${key}`, payload);
  },

  // Bulk save
  bulkSet: (settings) => {
    return api.put('/settings', { settings });
  }
};

// Extension API methods
export const extensionAPI = {
  // Get extension status
  getStatus: () => {
    return api.get('/extension/status');
  },

  // Get pending commands
  getCommands: () => {
    return api.get('/extension/commands');
  },

  // Send ping to extension
  ping: (data) => {
    return api.post('/extension/ping', data);
  },

  // Sync orders from extension
  syncOrders: (orders, platform) => {
    return api.post('/extension/sync', { orders, platform });
  },

  // Mark order as ready on platform
  markReady: (orderId, platform) => {
    return api.post('/extension/mark-ready', { orderId, platform });
  },

  // Cancel order on platform
  cancelOrder: (orderId, platform, reason) => {
    return api.post('/extension/cancel-order', { orderId, platform, reason });
  },

  // Get platform selectors
  getSelectors: (platform) => {
    return api.get(`/extension/selectors/${platform}`);
  },

  // Test extension connection
  test: () => {
    return api.get('/extension/test');
  },

  // Clear command queue
  clearCommands: () => {
    return api.delete('/extension/commands');
  },

  // Get extension logs
  getLogs: () => {
    return api.get('/extension/logs');
  },
};

// SMS API methods
export const smsAPI = {
  // Send test SMS
  sendTest: (recipient) => {
    return api.post('/sms/send-test', { recipient });
  },

  // Send order notification
  sendOrderNotification: (orderId) => {
    return api.post('/sms/send-order-notification', { orderId });
  },

  // Send ready notification
  sendReadyNotification: (orderId) => {
    return api.post('/sms/send-ready-notification', { orderId });
  },

  // Get SMS delivery status
  getStatus: (messageSid) => {
    return api.get(`/sms/status/${messageSid}`);
  },

  // Validate phone number
  validatePhone: (phone) => {
    return api.post('/sms/validate-phone', { phone });
  },

  // Get SMS configuration
  getConfig: () => {
    return api.get('/sms/config');
  },

  // Test SMS connectivity
  testConnectivity: () => {
    return api.get('/sms/test-connectivity');
  },
};

// Printer API methods
export const printerAPI = {
  // Get printer status
  getStatus: () => {
    return api.get('/printer/status');
  },

  // Print test receipt
  printTest: () => {
    return api.post('/printer/test');
  },

  // Print order receipt
  printOrder: (orderId) => {
    return api.post('/printer/print-order', { orderId });
  },

  // List available printers
  listPrinters: () => {
    return api.get('/printer/list');
  },

  // Reconnect printer
  reconnect: () => {
    return api.post('/printer/reconnect');
  },

  // Get printer configuration
  getConfig: () => {
    return api.get('/printer/config');
  },
};

// Voice Commands API methods
export const voiceAPI = {
  // Process voice command
  processCommand: (transcript, confidence) => {
    return api.post('/voice/process', { transcript, confidence });
  },

  // Get voice command history
  getHistory: () => {
    return api.get('/voice/history');
  },

  // Test voice command parsing
  testCommand: (transcript) => {
    return api.post('/voice/test', { transcript });
  },
};

// Health check
export const healthAPI = {
  check: () => {
    return api.get('/health');
  },
};

// Export default API instance
export default api;
