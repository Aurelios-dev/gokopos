const express = require('express');
const router = express.Router();
const printerService = require('../services/printerService');
const logger = require('../utils/logger');
const Settings = require('../models/Settings');

// Get printer status
router.get('/status', async (req, res) => {
  try {
    const status = await printerService.getPrinterStatus();
    
    res.json({
      success: true,
      data: status
    });
    
  } catch (error) {
    logger.error('Error getting printer status:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to get printer status'
    });
  }
});

// Print test receipt
router.post('/test', async (req, res) => {
  try {
    const result = await printerService.printTestReceipt();
    
    res.json({
      success: result.success,
      data: result,
      message: result.message
    });
    
  } catch (error) {
    logger.error('Error printing test receipt:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to print test receipt'
    });
  }
});

// Print order receipt
router.post('/print-order', async (req, res) => {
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
    
    const result = await printerService.printOrder(order);
    
    res.json({
      success: result.success,
      data: result,
      message: result.message
    });
    
  } catch (error) {
    logger.error('Error printing order:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to print order'
    });
  }
});

// List available printers
router.get('/list', async (req, res) => {
  try {
    const printers = await printerService.listAvailablePrinters();
    
    res.json({
      success: true,
      data: printers
    });
    
  } catch (error) {
    logger.error('Error listing printers:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to list printers'
    });
  }
});

// Reconnect printer
router.post('/reconnect', async (req, res) => {
  try {
    const connected = await printerService.reconnect();
    
    res.json({
      success: connected,
      data: {
        connected,
        timestamp: new Date().toISOString()
      },
      message: connected ? 'Printer reconnected successfully' : 'Failed to reconnect printer'
    });
    
  } catch (error) {
    logger.error('Error reconnecting printer:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to reconnect printer'
    });
  }
});

// Get printer configuration
router.get('/config', async (req, res) => {
  try {
    const enabledFallback = process.env.PRINTER_ENABLED !== 'false';
    const typeFallback = process.env.PRINTER_TYPE || 'epson';
    const interfaceFallback = process.env.PRINTER_INTERFACE || 'usb';
    const nameFallback = process.env.PRINTER_NAME || 'TM-T88V';
    const hostFallback = process.env.PRINTER_HOST || '';
    const portFallback = Number(process.env.PRINTER_PORT || 9100);
    const templateFallback = '';

    const enabled = await Settings.getValue('printer.enabled', enabledFallback);
    const type = await Settings.getValue('printer.type', typeFallback);
    const iface = await Settings.getValue('printer.interface', interfaceFallback);
    const name = await Settings.getValue('printer.name', nameFallback);
    const host = await Settings.getValue('printer.host', hostFallback);
    const port = await Settings.getValue('printer.port', portFallback);
    const template = await Settings.getValue('printer.template', templateFallback);

    const status = await printerService.getPrinterStatus();

    res.json({
      success: true,
      data: {
        enabled: typeof enabled === 'boolean' ? enabled : enabledFallback,
        type: typeof type === 'string' ? type : typeFallback,
        interface: typeof iface === 'string' ? iface : interfaceFallback,
        name: typeof name === 'string' ? name : nameFallback,
        host: typeof host === 'string' ? host : hostFallback,
        port: typeof port === 'number' ? port : portFallback,
        template: typeof template === 'string' ? template : templateFallback,
        runtime: status
      }
    });
  } catch (error) {
    logger.error('Error getting printer config:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to get printer configuration'
    });
  }
});

module.exports = router;
