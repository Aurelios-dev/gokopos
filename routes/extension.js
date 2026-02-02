const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const Settings = require('../models/Settings');
const smsService = require('../services/smsService');
const printerService = require('../services/printerService');
const logger = require('../utils/logger');

// Extension command queue (in production, use Redis)
const commandQueue = [];
const extensionStatus = {
  connected: false,
  lastPing: null,
  platform: null,
  version: '1.0.0'
};

const EXTENSION_ONLINE_TTL_MS = 15000;

function computeIsConnected() {
  const lastPing = extensionStatus.lastPing ? new Date(extensionStatus.lastPing).getTime() : 0;
  if (!lastPing) return false;
  return Date.now() - lastPing <= EXTENSION_ONLINE_TTL_MS;
}

function enqueueCommand(command) {
  commandQueue.push(command);
  return command;
}

router.enqueueCommand = enqueueCommand;

async function getExtensionConfig() {
  const enabled = await Settings.getValue('extension.enabled', true);
  const panelUrl = await Settings.getValue('extension.panelUrl', null);

  const platforms = {
    yemeksepeti: {
      readUrl: await Settings.getValue('extension.yemeksepeti.readUrl', null),
      writeUrl: await Settings.getValue('extension.yemeksepeti.writeUrl', null)
    },
    getir: {
      readUrl: await Settings.getValue('extension.getir.readUrl', null),
      writeUrl: await Settings.getValue('extension.getir.writeUrl', null)
    },
    trendyol: {
      readUrl: await Settings.getValue('extension.trendyol.readUrl', null),
      writeUrl: await Settings.getValue('extension.trendyol.writeUrl', null)
    }
  };

  const normalizedPlatforms = Object.fromEntries(
    Object.entries(platforms).map(([platform, p]) => {
      const readUrl = p?.readUrl ? String(p.readUrl).trim() : '';
      const writeUrl = p?.writeUrl ? String(p.writeUrl).trim() : '';

      const platformConfigured = Boolean(readUrl) && Boolean(writeUrl);

      return [
        platform,
        {
          readUrl: readUrl || null,
          writeUrl: writeUrl || null,
          configured: platformConfigured
        }
      ];
    })
  );

  const configured = Boolean(enabled) && Object.values(normalizedPlatforms).some((p) => Boolean(p.configured));

  return {
    enabled: Boolean(enabled),
    panelUrl: panelUrl ? String(panelUrl) : null,
    platforms: normalizedPlatforms,
    configured
  };
}

// Get extension status
router.get('/status', (req, res) => {
  getExtensionConfig()
    .then((config) => {
      extensionStatus.connected = computeIsConnected();
      res.json({
        success: true,
        data: {
          ...extensionStatus,
          queueLength: commandQueue.length,
          timestamp: new Date().toISOString(),
          config
        }
      });
    })
    .catch((error) => {
      logger.error('Error fetching extension config:', error);
      res.json({
        success: true,
        data: {
          ...extensionStatus,
          queueLength: commandQueue.length,
          timestamp: new Date().toISOString(),
          config: null
        }
      });
    });
});

router.get('/config', async (req, res) => {
  try {
    const config = await getExtensionConfig();
    res.json({
      success: true,
      data: config
    });
  } catch (error) {
    logger.error('Error fetching extension config:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to fetch extension config'
    });
  }
});

// Get pending commands for extension
router.get('/commands', (req, res) => {
  const commands = [...commandQueue];
  commandQueue.length = 0; // Clear queue
  
  res.json({
    success: true,
    data: commands,
    timestamp: new Date().toISOString()
  });
});

// Extension ping (heartbeat)
router.post('/ping', (req, res) => {
  const io = req.app.get('io');
  const { platform, version, url } = req.body;
  
  extensionStatus.connected = true;
  extensionStatus.lastPing = new Date();
  extensionStatus.platform = platform;
  extensionStatus.version = version;
  extensionStatus.url = url;

  if (io) {
    io.to('dashboard').emit('extension_status', {
      ...extensionStatus,
      queueLength: commandQueue.length
    });
  }
  
  logger.info(`Extension ping received: ${platform} v${version} at ${url}`);

  getExtensionConfig()
    .then((config) => {
      res.json({
        success: true,
        message: 'Ping received',
        timestamp: new Date().toISOString(),
        data: {
          config
        }
      });
    })
    .catch(() => {
      res.json({
        success: true,
        message: 'Ping received',
        timestamp: new Date().toISOString(),
        data: {
          config: null
        }
      });
    });
});

// Sync orders from extension
router.post('/sync', async (req, res) => {
  try {
    const io = req.app.get('io');
    const { orders, platform } = req.body;
    
    if (!Array.isArray(orders)) {
      return res.status(400).json({
        success: false,
        message: 'Orders must be an array'
      });
    }
    
    const results = [];
    
    for (const orderData of orders) {
      try {
        // Check if order already exists
        const existingOrder = await Order.findOne({ 
          orderId: orderData.orderId,
          platform: orderData.platform || platform 
        });
        
        if (existingOrder) {
          // Update existing order
          Object.assign(existingOrder, orderData);
          existingOrder.processing.lastSyncAt = new Date();
          existingOrder.processing.extensionProcessed = true;
          await existingOrder.save();
          
          results.push({
            orderId: orderData.orderId,
            action: 'updated',
            success: true
          });
          
          // Emit update
          io.emit('order_updated', existingOrder);
        } else {
          // Create new order
          const order = new Order({
            ...orderData,
            platform: orderData.platform || platform,
            processing: {
              extensionProcessed: true,
              lastSyncAt: new Date()
            }
          });
          
          await order.save();

          try {
            await printerService.printOrder(order);
          } catch (e) {
            logger.warn(`Printer print failed for ${order.orderId}: ${e.message}`);
          }

          try {
            await smsService.sendOrderNotification(order);
          } catch (e) {
            logger.warn(`SMS send failed for ${order.orderId}: ${e.message}`);
          }
          
          results.push({
            orderId: orderData.orderId,
            action: 'created',
            success: true
          });
          
          // Emit new order
          io.emit('new_order', order);
        }
        
        logger.info(`Order synced: ${orderData.orderId} (${platform})`);
        
      } catch (error) {
        logger.error(`Error syncing order ${orderData.orderId}:`, error);
        results.push({
          orderId: orderData.orderId,
          action: 'error',
          success: false,
          error: error.message
        });
      }
    }
    
    res.json({
      success: true,
      data: {
        processed: results.length,
        results
      },
      message: 'Orders synced successfully'
    });
    
  } catch (error) {
    logger.error('Error in extension sync:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to sync orders'
    });
  }
});

// Mark order as ready on platform
router.post('/mark-ready', async (req, res) => {
  try {
    const io = req.app.get('io');
    const { orderId, platform } = req.body;
    
    if (!orderId || !platform) {
      return res.status(400).json({
        success: false,
        message: 'orderId and platform are required'
      });
    }
    
    // Add command to queue
    enqueueCommand({
      id: Date.now().toString(),
      type: 'MARK_ORDER_READY',
      orderId,
      platform,
      timestamp: new Date().toISOString()
    });
    
    logger.info(`Command queued: MARK_ORDER_READY for ${orderId} on ${platform}`);

    if (io) {
      io.to('dashboard').emit('extension_status', {
        ...extensionStatus,
        queueLength: commandQueue.length
      });
    }
    
    res.json({
      success: true,
      message: 'Command queued successfully',
      data: {
        commandId: commandQueue[commandQueue.length - 1].id,
        queueLength: commandQueue.length
      }
    });
    
  } catch (error) {
    logger.error('Error marking order ready:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to mark order ready'
    });
  }
});

// Cancel order on platform
router.post('/cancel-order', async (req, res) => {
  try {
    const io = req.app.get('io');
    const { orderId, platform, reason } = req.body;
    
    if (!orderId || !platform) {
      return res.status(400).json({
        success: false,
        message: 'orderId and platform are required'
      });
    }
    
    // Add command to queue
    enqueueCommand({
      id: Date.now().toString(),
      type: 'CANCEL_ORDER',
      orderId,
      platform,
      reason: reason || 'Restaurant cancelled',
      timestamp: new Date().toISOString()
    });
    
    logger.info(`Command queued: CANCEL_ORDER for ${orderId} on ${platform}`);

    if (io) {
      io.to('dashboard').emit('extension_status', {
        ...extensionStatus,
        queueLength: commandQueue.length
      });
    }
    
    res.json({
      success: true,
      message: 'Cancel command queued successfully',
      data: {
        commandId: commandQueue[commandQueue.length - 1].id,
        queueLength: commandQueue.length
      }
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

// Call courier on platform
router.post('/call-courier', async (req, res) => {
  try {
    const io = req.app.get('io');
    const { orderId, platform } = req.body;

    if (!orderId || !platform) {
      return res.status(400).json({
        success: false,
        message: 'orderId and platform are required'
      });
    }

    enqueueCommand({
      id: Date.now().toString(),
      type: 'CALL_COURIER',
      orderId,
      platform,
      timestamp: new Date().toISOString()
    });

    logger.info(`Command queued: CALL_COURIER for ${orderId} on ${platform}`);

    if (io) {
      io.to('dashboard').emit('extension_status', {
        ...extensionStatus,
        queueLength: commandQueue.length
      });
    }

    res.json({
      success: true,
      message: 'Courier command queued successfully',
      data: {
        commandId: commandQueue[commandQueue.length - 1].id,
        queueLength: commandQueue.length
      }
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

// Mark order as delivered on platform
router.post('/mark-delivered', async (req, res) => {
  try {
    const io = req.app.get('io');
    const { orderId, platform } = req.body;

    if (!orderId || !platform) {
      return res.status(400).json({
        success: false,
        message: 'orderId and platform are required'
      });
    }

    enqueueCommand({
      id: Date.now().toString(),
      type: 'MARK_ORDER_DELIVERED',
      orderId,
      platform,
      timestamp: new Date().toISOString()
    });

    logger.info(`Command queued: MARK_ORDER_DELIVERED for ${orderId} on ${platform}`);

    if (io) {
      io.to('dashboard').emit('extension_status', {
        ...extensionStatus,
        queueLength: commandQueue.length
      });
    }

    res.json({
      success: true,
      message: 'Delivered command queued successfully',
      data: {
        commandId: commandQueue[commandQueue.length - 1].id,
        queueLength: commandQueue.length
      }
    });
  } catch (error) {
    logger.error('Error marking delivered:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to mark delivered'
    });
  }
});

// Get platform-specific selectors
router.get('/selectors/:platform', (req, res) => {
  const { platform } = req.params;
  
  const selectors = {
    yemeksepeti: {
      orderCards: '.order-card, .order-item, [data-testid="order-card"]',
      orderId: '.order-number, .order-id, [class*="order-number"]',
      customerName: '.customer-name, .customer-info, [class*="customer"]',
      restaurantName: '.restaurant-name, .store-name',
      items: '.order-items .item, .product-item',
      total: '.order-total, .total-amount, [class*="total"]',
      address: '.delivery-address, .customer-address',
      phone: '.customer-phone, .phone-number',
      readyButton: '.mark-ready, .ready-btn, [data-testid="ready-btn"]',
      cancelButton: '.cancel-order, .cancel-btn'
    },
    getir: {
      orderCards: '.order-item, [data-testid="order"], .order-card',
      orderId: '.order-number, .order-id, [class*="order-id"]',
      customerName: '.customer-name, .customer-info',
      restaurantName: '.restaurant-name, .store-name',
      items: '.order-items .item, .product-item',
      total: '.order-total, .total-amount',
      address: '.delivery-address, .customer-address',
      phone: '.customer-phone, .phone-number',
      readyButton: '.mark-ready, .ready-btn, [data-testid="ready-btn"]',
      cancelButton: '.cancel-order, .cancel-btn'
    },
    trendyol: {
      orderCards: '.order-card, .order-item, [data-testid="order"]',
      orderId: '.order-number, .order-id',
      customerName: '.customer-name, .customer-info',
      restaurantName: '.restaurant-name, .store-name',
      items: '.order-items .item, .product-item',
      total: '.order-total, .total-amount',
      address: '.delivery-address, .customer-address',
      phone: '.customer-phone, .phone-number',
      readyButton: '.mark-ready, .ready-btn',
      cancelButton: '.cancel-order, .cancel-btn'
    }
  };
  
  const platformSelectors = selectors[platform];
  
  if (!platformSelectors) {
    return res.status(404).json({
      success: false,
      message: `Selectors not found for platform: ${platform}`
    });
  }
  
  res.json({
    success: true,
    data: platformSelectors
  });
});

// Extension test endpoint
router.get('/test', (req, res) => {
  res.json({
    success: true,
    message: 'Extension API is working',
    data: {
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      environment: process.env.NODE_ENV || 'development'
    }
  });
});

// Clear command queue (admin only)
router.delete('/commands', (req, res) => {
  const clearedCount = commandQueue.length;
  commandQueue.length = 0;
  
  logger.info(`Command queue cleared: ${clearedCount} commands removed`);
  
  res.json({
    success: true,
    message: `Cleared ${clearedCount} commands from queue`
  });
});

// Get extension logs (for debugging)
router.get('/logs', (req, res) => {
  // This would typically read from a log file or database
  // For now, return recent activity
  res.json({
    success: true,
    data: {
      status: extensionStatus,
      recentCommands: commandQueue.slice(-10),
      timestamp: new Date().toISOString()
    }
  });
});

module.exports = router;
