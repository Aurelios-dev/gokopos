const express = require('express');
const router = express.Router();
const smsService = require('../services/smsService');
const logger = require('../utils/logger');
const Settings = require('../models/Settings');

// Send test SMS
router.post('/send-test', async (req, res) => {
  try {
    const { recipient } = req.body;
    
    if (!recipient) {
      return res.status(400).json({
        success: false,
        message: 'Recipient phone number is required'
      });
    }
    
    const result = await smsService.sendTestMessage(recipient);
    
    res.json({
      success: result.success,
      data: result,
      message: result.message
    });
    
  } catch (error) {
    logger.error('Error sending test SMS:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to send test SMS'
    });
  }
});

// Send order notification
router.post('/send-order-notification', async (req, res) => {
  try {
    const { orderId } = req.body;
    
    if (!orderId) {
      return res.status(400).json({
        success: false,
        message: 'Order ID is required'
      });
    }
    
    const Order = require('../models/Order');
    const order = await Order.findById(orderId);
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }
    
    const result = await smsService.sendOrderNotification(order);
    
    res.json({
      success: result.success,
      data: result,
      message: result.message
    });
    
  } catch (error) {
    logger.error('Error sending order notification:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to send order notification'
    });
  }
});

// Send ready notification
router.post('/send-ready-notification', async (req, res) => {
  try {
    const { orderId } = req.body;
    
    if (!orderId) {
      return res.status(400).json({
        success: false,
        message: 'Order ID is required'
      });
    }
    
    const Order = require('../models/Order');
    const order = await Order.findById(orderId);
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }
    
    const result = await smsService.sendReadyNotification(order);
    
    res.json({
      success: result.success,
      data: result,
      message: result.message
    });
    
  } catch (error) {
    logger.error('Error sending ready notification:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to send ready notification'
    });
  }
});

// Get SMS delivery status
router.get('/status/:messageSid', async (req, res) => {
  try {
    const { messageSid } = req.params;
    
    const status = await smsService.getDeliveryStatus(messageSid);
    
    if (!status) {
      return res.status(404).json({
        success: false,
        message: 'Message not found'
      });
    }
    
    res.json({
      success: true,
      data: status
    });
    
  } catch (error) {
    logger.error('Error getting SMS status:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to get SMS status'
    });
  }
});

// Validate phone number
router.post('/validate-phone', (req, res) => {
  try {
    const { phone } = req.body;
    
    if (!phone) {
      return res.status(400).json({
        success: false,
        message: 'Phone number is required'
      });
    }
    
    const validatedPhone = smsService.validatePhoneNumber(phone);
    
    res.json({
      success: true,
      data: {
        original: phone,
        validated: validatedPhone,
        isValid: !!validatedPhone
      }
    });
    
  } catch (error) {
    logger.error('Error validating phone number:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to validate phone number'
    });
  }
});

// Get SMS configuration
router.get('/config', async (req, res) => {
  try {
    const enabledFallback = process.env.SMS_ENABLED !== 'false';
    const recipientsFallback = process.env.SMS_RECIPIENTS ?
      process.env.SMS_RECIPIENTS.split(',').map(num => num.trim()) : [];
    const templateFallback = 'Siparişiniz hazırlanıyor. Sipariş No: {{orderId}}';

    const enabled = await Settings.getValue('sms.enabled', enabledFallback);
    const recipients = await Settings.getValue('sms.recipients', recipientsFallback);
    const template = await Settings.getValue('sms.template', templateFallback);

    const config = {
      fromNumber: process.env.TWILIO_FROM_NUMBER,
      recipients: Array.isArray(recipients) ? recipients : recipientsFallback,
      enabled: typeof enabled === 'boolean' ? enabled : enabledFallback,
      template: typeof template === 'string' ? template : templateFallback,
      accountSid: process.env.TWILIO_ACCOUNT_SID ? '***' + process.env.TWILIO_ACCOUNT_SID.slice(-4) : null
    };

    res.json({
      success: true,
      data: config
    });
  } catch (error) {
    logger.error('Error getting SMS config:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to get SMS configuration'
    });
  }
});

// Test SMS service connectivity
router.get('/test-connectivity', async (req, res) => {
  try {
    // Test Twilio connectivity
    const account = await smsService.client.api.accounts(process.env.TWILIO_ACCOUNT_SID).fetch();
    
    res.json({
      success: true,
      data: {
        connected: true,
        account: {
          sid: account.sid,
          friendlyName: account.friendlyName,
          status: account.status,
          dateCreated: account.dateCreated
        },
        fromNumber: process.env.TWILIO_FROM_NUMBER,
        recipients: process.env.SMS_RECIPIENTS ? 
          process.env.SMS_RECIPIENTS.split(',').map(num => num.trim()).length : 0
      },
      message: 'SMS service is connected and ready'
    });
    
  } catch (error) {
    logger.error('SMS connectivity test failed:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'SMS service connectivity test failed'
    });
  }
});

module.exports = router;
