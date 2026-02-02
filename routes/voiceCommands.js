const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const logger = require('../utils/logger');

// Process voice command
router.post('/process', async (req, res) => {
  try {
    const io = req.app.get('io');
    const { transcript, confidence } = req.body;
    
    if (!transcript) {
      return res.status(400).json({
        success: false,
        message: 'Voice transcript is required'
      });
    }
    
    logger.info(`Voice command received: "${transcript}" (confidence: ${confidence})`);
    
    // Parse the voice command
    const command = parseVoiceCommand(transcript);
    
    if (!command) {
      return res.json({
        success: false,
        message: 'Could not understand the command',
        transcript,
        suggestions: [
          'Try saying: "sistem [sipariş-no] hazır"',
          'Try saying: "sistem durum"',
          'Try saying: "sistem iptal [sipariş-no]"'
        ]
      });
    }
    
    let result;
    
    switch (command.type) {
      case 'MARK_READY':
        result = await handleMarkReady(command.orderId, io);
        break;
      case 'CANCEL_ORDER':
        result = await handleCancelOrder(command.orderId, command.reason, io);
        break;
      case 'GET_STATUS':
        result = await handleGetStatus();
        break;
      case 'GET_ORDER_STATUS':
        result = await handleGetOrderStatus(command.orderId);
        break;
      default:
        result = {
          success: false,
          message: 'Unknown command type'
        };
    }
    
    // Emit voice command processed event
    io.emit('voice_command_processed', {
      transcript,
      command,
      result,
      timestamp: new Date().toISOString()
    });
    
    res.json({
      success: true,
      data: {
        transcript,
        command,
        result,
        response: generateVoiceResponse(command, result)
      }
    });
    
  } catch (error) {
    logger.error('Error processing voice command:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to process voice command'
    });
  }
});

// Parse voice command
function parseVoiceCommand(transcript) {
  const normalized = transcript.toLowerCase().trim();
  
  // Mark order ready commands
  const readyPatterns = [
    /sistem\s+([a-zA-Z]{2,}-?\d+)\s+hazır/,
    /hazır\s+([a-zA-Z]{2,}-?\d+)/,
    /([a-zA-Z]{2,}-?\d+)\s+hazır/
  ];
  
  for (const pattern of readyPatterns) {
    const match = normalized.match(pattern);
    if (match) {
      return {
        type: 'MARK_READY',
        orderId: match[1].toUpperCase(),
        original: transcript
      };
    }
  }
  
  // Cancel order commands
  const cancelPatterns = [
    /sistem\s+([a-zA-Z]{2,}-?\d+)\s+iptal/,
    /iptal\s+([a-zA-Z]{2,}-?\d+)/,
    /([a-zA-Z]{2,}-?\d+)\s+iptal/
  ];
  
  for (const pattern of cancelPatterns) {
    const match = normalized.match(pattern);
    if (match) {
      return {
        type: 'CANCEL_ORDER',
        orderId: match[1].toUpperCase(),
        reason: 'Voice command cancellation',
        original: transcript
      };
    }
  }
  
  // Get status commands
  const statusPatterns = [
    /sistem\s+durum/,
    /durum\s+sistem/,
    /sistem\s+ne\s+var/,
    /aktif\s+siparişler/
  ];
  
  for (const pattern of statusPatterns) {
    if (pattern.test(normalized)) {
      return {
        type: 'GET_STATUS',
        original: transcript
      };
    }
  }
  
  // Get specific order status
  const orderStatusPatterns = [
    /sistem\s+([a-zA-Z]{2,}-?\d+)\s+durum/,
    /([a-zA-Z]{2,}-?\d+)\s+durum/,
    /([a-zA-Z]{2,}-?\d+)\s+ne\s+durumda/
  ];
  
  for (const pattern of orderStatusPatterns) {
    const match = normalized.match(pattern);
    if (match) {
      return {
        type: 'GET_ORDER_STATUS',
        orderId: match[1].toUpperCase(),
        original: transcript
      };
    }
  }
  
  return null;
}

// Handle mark ready command
async function handleMarkReady(orderId, io) {
  try {
    const order = await Order.findOne({ orderId });
    
    if (!order) {
      return {
        success: false,
        message: `Sipariş bulunamadı: ${orderId}`
      };
    }
    
    if (order.status === 'ready') {
      return {
        success: false,
        message: `Sipariş zaten hazır: ${orderId}`
      };
    }
    
    await order.markAsReady();
    
    // Send SMS notification
    const smsService = require('../services/smsService');
    await smsService.sendReadyNotification(order);
    
    // Add extension command
    const extensionRoutes = require('./extension');
    await extensionRoutes.post('/mark-ready', { body: { orderId, platform: order.platform } });
    
    // Emit real-time update
    io.emit('order_ready', order);
    
    logger.info(`Order ${orderId} marked as ready via voice command`);
    
    return {
      success: true,
      message: `${orderId} hazır olarak işaretlendi`,
      order
    };
    
  } catch (error) {
    logger.error('Error handling mark ready command:', error);
    return {
      success: false,
      message: 'Sipariş hazır işaretlenemedi',
      error: error.message
    };
  }
}

// Handle cancel order command
async function handleCancelOrder(orderId, reason, io) {
  try {
    const order = await Order.findOne({ orderId });
    
    if (!order) {
      return {
        success: false,
        message: `Sipariş bulunamadı: ${orderId}`
      };
    }
    
    if (order.status === 'delivered') {
      return {
        success: false,
        message: `Teslim edilmiş sipariş iptal edilemez: ${orderId}`
      };
    }
    
    order.status = 'cancelled';
    if (reason) {
      order.notes = (order.notes || '') + `\nİptal sebebi: ${reason}`;
    }
    await order.save();
    
    // Emit real-time update
    io.emit('order_cancelled', order);
    
    logger.info(`Order ${orderId} cancelled via voice command: ${reason}`);
    
    return {
      success: true,
      message: `${orderId} iptal edildi`,
      order
    };
    
  } catch (error) {
    logger.error('Error handling cancel order command:', error);
    return {
      success: false,
      message: 'Sipariş iptal edilemedi',
      error: error.message
    };
  }
}

// Handle get status command
async function handleGetStatus() {
  try {
    const [
      pendingOrders,
      preparingOrders,
      readyOrders,
      totalOrders
    ] = await Promise.all([
      Order.countDocuments({ status: 'pending' }),
      Order.countDocuments({ status: 'preparing' }),
      Order.countDocuments({ status: 'ready' }),
      Order.countDocuments({ status: { $in: ['pending', 'preparing', 'ready'] } })
    ]);
    
    return {
      success: true,
      message: `Toplam ${totalOrders} aktif sipariş var. ${pendingOrders} bekleyen, ${preparingOrders} hazırlanan, ${readyOrders} hazır sipariş.`,
      stats: {
        total: totalOrders,
        pending: pendingOrders,
        preparing: preparingOrders,
        ready: readyOrders
      }
    };
    
  } catch (error) {
    logger.error('Error handling get status command:', error);
    return {
      success: false,
      message: 'Durum bilgisi alınamadı',
      error: error.message
    };
  }
}

// Handle get order status command
async function handleGetOrderStatus(orderId) {
  try {
    const order = await Order.findOne({ orderId });
    
    if (!order) {
      return {
        success: false,
        message: `Sipariş bulunamadı: ${orderId}`
      };
    }
    
    const statusText = {
      'pending': 'bekleyen',
      'preparing': 'hazırlanan',
      'ready': 'hazır',
      'picked_up': 'kuryede',
      'delivered': 'teslim edildi',
      'cancelled': 'iptal edildi'
    };
    
    return {
      success: true,
      message: `Sipariş ${orderId} durumu: ${statusText[order.status] || order.status}`,
      order
    };
    
  } catch (error) {
    logger.error('Error handling get order status command:', error);
    return {
      success: false,
      message: 'Sipariş durumu alınamadı',
      error: error.message
    };
  }
}

// Generate voice response
function generateVoiceResponse(command, result) {
  if (!result.success) {
    return `Üzgünüm, ${result.message}`;
  }
  
  switch (command.type) {
    case 'MARK_READY':
      return `Tamamdır, ${command.orderId} hazır olarak işaretlendi ve müşteriye bildirim gönderildi.`;
    case 'CANCEL_ORDER':
      return `Anlaşıldı, ${command.orderId} iptal edildi.`;
    case 'GET_STATUS':
      return result.message;
    case 'GET_ORDER_STATUS':
      return result.message;
    default:
      return 'Komut işlendi.';
  }
}

// Get voice command history
router.get('/history', async (req, res) => {
  try {
    // This would typically fetch from a database
    // For now, return recent commands from memory
    res.json({
      success: true,
      data: [],
      message: 'Voice command history (not implemented yet)'
    });
    
  } catch (error) {
    logger.error('Error getting voice command history:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to get voice command history'
    });
  }
});

// Test voice command processing
router.post('/test', (req, res) => {
  try {
    const { transcript } = req.body;
    
    if (!transcript) {
      return res.status(400).json({
        success: false,
        message: 'Transcript is required'
      });
    }
    
    const command = parseVoiceCommand(transcript);
    
    res.json({
      success: true,
      data: {
        transcript,
        command,
        parsed: !!command
      }
    });
    
  } catch (error) {
    logger.error('Error testing voice command:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to test voice command'
    });
  }
});

module.exports = router;
