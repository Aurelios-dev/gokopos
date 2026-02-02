const express = require('express');
const router = express.Router();
const Settings = require('../models/Settings');
const logger = require('../utils/logger');
const printerService = require('../services/printerService');

router.get('/', async (req, res) => {
  try {
    const { category } = req.query;

    const query = {};
    if (category) query.category = category;

    const settings = await Settings.find(query).sort({ category: 1, key: 1 });

    res.json({
      success: true,
      data: settings
    });
  } catch (error) {
    logger.error('Error fetching settings:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to fetch settings'
    });
  }
});

router.get('/:key', async (req, res) => {
  try {
    const setting = await Settings.findOne({ key: req.params.key });

    if (!setting) {
      return res.status(404).json({
        success: false,
        message: 'Setting not found'
      });
    }

    res.json({
      success: true,
      data: setting
    });
  } catch (error) {
    logger.error('Error fetching setting:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to fetch setting'
    });
  }
});

router.put('/:key', async (req, res) => {
  try {
    const { value, description = '', category = 'general' } = req.body;

    if (typeof value === 'undefined') {
      return res.status(400).json({
        success: false,
        message: 'value is required'
      });
    }

    const setting = await Settings.findOneAndUpdate(
      { key: req.params.key },
      { key: req.params.key, value, description, category },
      { upsert: true, new: true }
    );

    if (String(setting.key).startsWith('printer.')) {
      try {
        await printerService.reconnect();
      } catch (e) {
        logger.warn('Printer reconnect failed after setting update');
      }
    }

    const io = req.app.get('io');
    if (io) {
      io.to('dashboard').emit('settings_updated', {
        key: setting.key,
        category: setting.category,
        updatedAt: setting.updatedAt
      });
    }

    res.json({
      success: true,
      data: setting,
      message: 'Setting saved'
    });
  } catch (error) {
    logger.error('Error saving setting:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to save setting'
    });
  }
});

router.put('/', async (req, res) => {
  try {
    const { settings } = req.body;

    if (!Array.isArray(settings)) {
      return res.status(400).json({
        success: false,
        message: 'settings must be an array'
      });
    }

    const results = [];
    let shouldReconnectPrinter = false;

    for (const item of settings) {
      const { key, value, description = '', category = 'general' } = item || {};

      if (!key || typeof value === 'undefined') {
        results.push({
          key: key || null,
          success: false,
          message: 'key and value are required'
        });
        continue;
      }

      const setting = await Settings.findOneAndUpdate(
        { key },
        { key, value, description, category },
        { upsert: true, new: true }
      );

      if (String(key).startsWith('printer.')) {
        shouldReconnectPrinter = true;
      }

      results.push({ key, success: true, data: setting });
    }

    const io = req.app.get('io');
    if (io) {
      io.to('dashboard').emit('settings_updated', {
        keys: results.filter(r => r.success).map(r => r.key),
        timestamp: new Date().toISOString()
      });
    }

    res.json({
      success: true,
      data: {
        processed: results.length,
        results
      },
      message: 'Settings saved'
    });

    if (shouldReconnectPrinter) {
      try {
        await printerService.reconnect();
      } catch (e) {
        logger.warn('Printer reconnect failed after bulk settings update');
      }
    }
  } catch (error) {
    logger.error('Error saving settings:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'Failed to save settings'
    });
  }
});

module.exports = router;
