const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const logger = require('../utils/logger');
const smsService = require('../services/smsService');
const printerService = require('../services/printerService');
const extensionRoutes = require('./extension');

const safePercentChange = (current, previous) => {
  const prev = typeof previous === 'number' ? previous : 0;
  const cur = typeof current === 'number' ? current : 0;
  if (!prev) return cur ? 100 : 0;
  return ((cur - prev) / prev) * 100;
};

// Get all active orders
router.get('/', async (req, res) => {
  try {
    const { status, platform, limit = 50, page = 1 } = req.query;
    
    // Build query
    const query = {};
    if (status) query.status = status;
    if (platform) query.platform = platform;
    
    // For active orders by default
    if (!status && !platform) {
      query.status = { $in: ['pending', 'preparing', 'ready', 'picked_up'] };
    }
    
    const orders = await Order.find(query)
      .sort({ orderTime: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));
    
    const total = await Order.countDocuments(query);
    
    res.json({
      success: true,
      data: orders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    logger.error('Error fetching orders:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to fetch orders'
    });
  }
});

// Get order by ID
router.get('/:id', async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }
    
    res.json({
      success: true,
      data: order
    });
  } catch (error) {
    logger.error('Error fetching order:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to fetch order'
    });
  }
});

// Create new order
router.post('/', async (req, res) => {
  try {
    const io = req.app.get('io');
    
    const order = new Order(req.body);
    await order.save();

    await smsService.sendOrderNotification(order);
    await printerService.printOrder(order);
    
    // Emit real-time update to dashboard
    io.emit('new_order', order);
    
    logger.info(`New order created: ${order.orderId}`);
    
    res.status(201).json({
      success: true,
      data: order,
      message: 'Order created successfully'
    });
  } catch (error) {
    logger.error('Error creating order:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to create order'
    });
  }
});

// Update order status
router.put('/:id/status', async (req, res) => {
  try {
    const io = req.app.get('io');
    const { status } = req.body;
    
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }
    
    const oldStatus = order.status;
    order.status = status;
    await order.save();
    
    // Send ready notification if status changed to ready
    if (status === 'ready' && oldStatus !== 'ready') {
      await smsService.sendReadyNotification(order);
    }
    
    // Emit real-time update
    io.emit('order_status_updated', {
      orderId: order._id,
      oldStatus,
      newStatus: status,
      order
    });
    
    logger.info(`Order ${order.orderId} status updated: ${oldStatus} -> ${status}`);
    
    res.json({
      success: true,
      data: order,
      message: 'Order status updated successfully'
    });
  } catch (error) {
    logger.error('Error updating order status:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to update order status'
    });
  }
});

// Mark order as ready
router.post('/:id/ready', async (req, res) => {
  try {
    const io = req.app.get('io');
    
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }
    
    if (order.status === 'ready') {
      return res.status(400).json({
        success: false,
        message: 'Order is already marked as ready'
      });
    }
    
    await order.markAsReady();

    await smsService.sendReadyNotification(order);

    if (order.platform && order.orderId && typeof extensionRoutes.enqueueCommand === 'function') {
      extensionRoutes.enqueueCommand({
        id: Date.now().toString(),
        type: 'MARK_ORDER_READY',
        orderId: order.orderId,
        platform: order.platform,
        timestamp: new Date().toISOString()
      });
    }
    
    // Emit real-time update
    io.emit('order_ready', order);
    
    logger.info(`Order ${order.orderId} marked as ready`);
    
    res.json({
      success: true,
      data: order,
      message: 'Order marked as ready successfully'
    });
  } catch (error) {
    logger.error('Error marking order as ready:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to mark order as ready'
    });
  }
});

// Call courier
router.post('/:id/call-courier', async (req, res) => {
  try {
    const io = req.app.get('io');

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    if (order.status === 'cancelled' || order.status === 'delivered') {
      return res.status(400).json({
        success: false,
        message: 'Cannot call courier for cancelled/delivered order'
      });
    }

    const oldStatus = order.status;
    order.status = 'picked_up';
    await order.save();

    if (order.platform && order.orderId && typeof extensionRoutes.enqueueCommand === 'function') {
      extensionRoutes.enqueueCommand({
        id: Date.now().toString(),
        type: 'CALL_COURIER',
        orderId: order.orderId,
        platform: order.platform,
        timestamp: new Date().toISOString()
      });
    }

    io.emit('order_status_updated', {
      orderId: order._id,
      oldStatus,
      newStatus: order.status,
      order
    });

    res.json({
      success: true,
      data: order,
      message: 'Courier call queued successfully'
    });
  } catch (error) {
    logger.error('Error calling courier:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to call courier'
    });
  }
});

// Mark order as delivered
router.post('/:id/deliver', async (req, res) => {
  try {
    const io = req.app.get('io');

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    if (order.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: 'Cannot deliver cancelled order'
      });
    }

    const oldStatus = order.status;
    order.status = 'delivered';
    await order.save();

    if (order.platform && order.orderId && typeof extensionRoutes.enqueueCommand === 'function') {
      extensionRoutes.enqueueCommand({
        id: Date.now().toString(),
        type: 'MARK_ORDER_DELIVERED',
        orderId: order.orderId,
        platform: order.platform,
        timestamp: new Date().toISOString()
      });
    }

    io.emit('order_status_updated', {
      orderId: order._id,
      oldStatus,
      newStatus: order.status,
      order
    });

    res.json({
      success: true,
      data: order,
      message: 'Order marked as delivered successfully'
    });
  } catch (error) {
    logger.error('Error marking order as delivered:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to mark order as delivered'
    });
  }
});

// Get today's statistics
router.get('/stats/today', async (req, res) => {
  try {
    const stats = await Order.getTodayStats();
    
    // Get additional stats
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const [
      totalOrders,
      activeOrders,
      completedOrders,
      totalRevenue
    ] = await Promise.all([
      Order.countDocuments({
        orderTime: { $gte: today, $lt: tomorrow }
      }),
      Order.countDocuments({
        orderTime: { $gte: today, $lt: tomorrow },
        status: { $in: ['pending', 'preparing', 'ready', 'picked_up'] }
      }),
      Order.countDocuments({
        orderTime: { $gte: today, $lt: tomorrow },
        status: 'delivered'
      }),
      Order.aggregate([
        {
          $match: {
            orderTime: { $gte: today, $lt: tomorrow }
          }
        },
        {
          $group: {
            _id: null,
            total: { $sum: '$total' }
          }
        }
      ])
    ]);
    
    res.json({
      success: true,
      data: {
        totalOrders,
        activeOrders,
        completedOrders,
        totalRevenue: totalRevenue[0]?.total || 0,
        platformStats: stats
      }
    });
  } catch (error) {
    logger.error('Error fetching today stats:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to fetch today statistics'
    });
  }
});

// Get statistics for a date range (used by Statistics page)
router.get('/stats/range', async (req, res) => {
  try {
    const { start, end } = req.query;

    const endDate = end ? new Date(end) : new Date();
    const startDate = start ? new Date(start) : new Date(endDate.getTime() - 7 * 24 * 60 * 60 * 1000);

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid start/end date'
      });
    }

    startDate.setHours(0, 0, 0, 0);
    const endExclusive = new Date(endDate);
    endExclusive.setHours(0, 0, 0, 0);
    endExclusive.setDate(endExclusive.getDate() + 1);

    const periodMs = endExclusive.getTime() - startDate.getTime();
    const prevStart = new Date(startDate.getTime() - periodMs);
    const prevEnd = new Date(startDate.getTime());

    const prepMinutesExpr = {
      $cond: [
        { $and: [{ $ne: ['$readyTime', null] }, { $ne: ['$orderTime', null] }] },
        { $divide: [{ $subtract: ['$readyTime', '$orderTime'] }, 1000 * 60] },
        null
      ]
    };

    const [summaryAgg, prevSummaryAgg, dailyAgg, hourlyAgg, platformAgg] = await Promise.all([
      Order.aggregate([
        { $match: { orderTime: { $gte: startDate, $lt: endExclusive } } },
        { $addFields: { prepMinutes: prepMinutesExpr } },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            totalRevenue: { $sum: '$total' },
            avgOrderValue: { $avg: '$total' },
            avgPreparationTime: { $avg: '$prepMinutes' }
          }
        }
      ]),
      Order.aggregate([
        { $match: { orderTime: { $gte: prevStart, $lt: prevEnd } } },
        { $addFields: { prepMinutes: prepMinutesExpr } },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            totalRevenue: { $sum: '$total' },
            avgOrderValue: { $avg: '$total' },
            avgPreparationTime: { $avg: '$prepMinutes' }
          }
        }
      ]),
      Order.aggregate([
        { $match: { orderTime: { $gte: startDate, $lt: endExclusive } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$orderTime' } },
            orders: { $sum: 1 },
            revenue: { $sum: '$total' }
          }
        },
        { $sort: { _id: 1 } }
      ]),
      Order.aggregate([
        { $match: { orderTime: { $gte: startDate, $lt: endExclusive } } },
        {
          $group: {
            _id: { $dateToString: { format: '%H:00', date: '$orderTime' } },
            orders: { $sum: 1 }
          }
        },
        { $sort: { _id: 1 } }
      ]),
      Order.aggregate([
        { $match: { orderTime: { $gte: startDate, $lt: endExclusive } } },
        {
          $group: {
            _id: '$platform',
            value: { $sum: 1 },
            revenue: { $sum: '$total' }
          }
        },
        { $sort: { value: -1 } }
      ])
    ]);

    const summary = summaryAgg[0] || {
      totalOrders: 0,
      totalRevenue: 0,
      avgOrderValue: 0,
      avgPreparationTime: 0
    };

    const prevSummary = prevSummaryAgg[0] || {
      totalOrders: 0,
      totalRevenue: 0,
      avgOrderValue: 0,
      avgPreparationTime: 0
    };

    const platformColors = {
      yemeksepeti: '#fb923c',
      getir: '#a855f7',
      trendyol: '#6366f1'
    };

    const platformNames = {
      yemeksepeti: 'YemekSepeti',
      getir: 'Getir',
      trendyol: 'Trendyol'
    };

    res.json({
      success: true,
      data: {
        summary: {
          totalOrders: summary.totalOrders || 0,
          totalRevenue: summary.totalRevenue || 0,
          avgOrderValue: summary.avgOrderValue || 0,
          avgPreparationTime: summary.avgPreparationTime || 0,
          growth: {
            orders: safePercentChange(summary.totalOrders || 0, prevSummary.totalOrders || 0),
            revenue: safePercentChange(summary.totalRevenue || 0, prevSummary.totalRevenue || 0),
            avgOrderValue: safePercentChange(summary.avgOrderValue || 0, prevSummary.avgOrderValue || 0),
            preparationTime: safePercentChange(summary.avgPreparationTime || 0, prevSummary.avgPreparationTime || 0)
          }
        },
        dailyData: dailyAgg.map((d) => ({ date: d._id, orders: d.orders, revenue: d.revenue })),
        hourlyData: hourlyAgg.map((h) => ({ hour: h._id, orders: h.orders })),
        platformStats: platformAgg.map((p) => ({
          name: platformNames[p._id] || String(p._id),
          value: p.value,
          revenue: p.revenue,
          color: platformColors[p._id] || '#94a3b8'
        }))
      }
    });
  } catch (error) {
    logger.error('Error fetching range stats:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to fetch statistics'
    });
  }
});

// Development-only: seed test orders
router.post('/dev/seed', async (req, res) => {
  try {
    if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({
        success: false,
        message: 'Not allowed'
      });
    }

    const io = req.app.get('io');
    const count = Math.min(50, Math.max(1, Number(req.body?.count || 10)));
    const platforms = ['yemeksepeti', 'getir', 'trendyol'];
    const statuses = ['pending', 'preparing', 'ready'];

    for (let i = 0; i < count; i += 1) {
      const platform = platforms[i % platforms.length];
      const status = statuses[i % statuses.length];
      const orderId = `${platform.slice(0, 2).toUpperCase()}-${Date.now()}-${i}`;

      const items = [
        { name: 'Margherita Pizza', quantity: 1 + (i % 2), price: 120 },
        { name: 'Ayran', quantity: 1, price: 25 }
      ];
      const total = items.reduce((sum, it) => sum + it.quantity * it.price, 0);

      const order = new Order({
        orderId,
        platform,
        status,
        orderTime: new Date(Date.now() - i * 3 * 60 * 1000),
        estimatedTime: 30,
        customer: {
          name: `Test Müşteri ${i + 1}`,
          phone: `+9053${String(1000000 + i).slice(-7)}`,
          address: `Test Mah. ${i + 1}. Sokak No:${i + 10}`
        },
        restaurant: {
          name: 'Gokopos Test Restoran',
          phone: '+902121111111',
          address: 'Test Adres'
        },
        items,
        total,
        paymentMethod: 'cash',
        deliveryType: 'delivery',
        processing: {
          extensionProcessed: false,
          lastSyncAt: null,
          syncAttempts: 0
        }
      });

      await order.save();
      if (io) io.emit('new_order', order);
    }

    res.json({
      success: true,
      data: { created: count },
      message: 'Test orders created'
    });
  } catch (error) {
    logger.error('Error seeding orders:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to seed orders'
    });
  }
});

// Get orders by platform
router.get('/platform/:platform', async (req, res) => {
  try {
    const { platform } = req.params;
    const { status } = req.query;
    
    const query = { platform };
    if (status) query.status = status;
    
    const orders = await Order.find(query)
      .sort({ orderTime: -1 })
      .limit(100);
    
    res.json({
      success: true,
      data: orders
    });
  } catch (error) {
    logger.error('Error fetching orders by platform:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to fetch orders by platform'
    });
  }
});

// Cancel order
router.post('/:id/cancel', async (req, res) => {
  try {
    const io = req.app.get('io');
    const { reason } = req.body;
    
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }
    
    if (order.status === 'delivered') {
      return res.status(400).json({
        success: false,
        message: 'Cannot cancel delivered order'
      });
    }
    
    order.status = 'cancelled';
    if (reason) {
      order.notes = (order.notes || '') + `\nİptal sebebi: ${reason}`;
    }
    await order.save();

    if (order.platform && order.orderId && typeof extensionRoutes.enqueueCommand === 'function') {
      extensionRoutes.enqueueCommand({
        id: Date.now().toString(),
        type: 'CANCEL_ORDER',
        orderId: order.orderId,
        platform: order.platform,
        reason: reason || 'Restaurant cancelled',
        timestamp: new Date().toISOString()
      });
    }
    
    // Emit real-time update
    io.emit('order_cancelled', order);
    
    logger.info(`Order ${order.orderId} cancelled: ${reason || 'No reason'}`);
    
    res.json({
      success: true,
      data: order,
      message: 'Order cancelled successfully'
    });
  } catch (error) {
    logger.error('Error cancelling order:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to cancel order'
    });
  }
});

module.exports = router;
