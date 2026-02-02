const twilio = require('twilio');
const logger = require('../utils/logger');
const Order = require('../models/Order');
const Settings = require('../models/Settings');

class SMSService {
  constructor() {
    this.client = twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN
    );
    this.fromNumber = process.env.TWILIO_FROM_NUMBER;
    this.recipients = process.env.SMS_RECIPIENTS ? 
      process.env.SMS_RECIPIENTS.split(',').map(num => num.trim()) : [];
    this.enabled = process.env.SMS_ENABLED !== 'false';
    this.template = 'Siparişiniz hazırlanıyor. Sipariş No: {{orderId}}';
  }

  async loadSettings() {
    try {
      const enabled = await Settings.getValue('sms.enabled', this.enabled);
      const recipients = await Settings.getValue('sms.recipients', this.recipients);
      const template = await Settings.getValue('sms.template', this.template);

      this.enabled = typeof enabled === 'boolean' ? enabled : this.enabled;
      this.recipients = Array.isArray(recipients) ? recipients : this.recipients;
      this.template = typeof template === 'string' && template ? template : this.template;
    } catch (error) {
      logger.warn('SMS settings could not be loaded from DB, using env defaults');
    }
  }

  async sendOrderNotification(order) {
    try {
      await this.loadSettings();

      if (!this.enabled) {
        return {
          success: true,
          results: [],
          message: 'SMS disabled by settings'
        };
      }

      const message = this.template
        ? this.formatTemplate(this.template, order)
        : this.formatOrderMessage(order);
      const results = [];

      // Send to all configured recipients
      for (const recipient of this.recipients) {
        try {
          const result = await this.client.messages.create({
            body: message,
            from: this.fromNumber,
            to: recipient
          });
          
          results.push({
            recipient,
            success: true,
            messageId: result.sid,
            status: result.status
          });
          
          logger.info(`SMS sent to ${recipient}: ${result.sid}`);
        } catch (error) {
          results.push({
            recipient,
            success: false,
            error: error.message
          });
          
          logger.error(`Failed to send SMS to ${recipient}:`, error);
        }
      }

      // Update order notification status
      await Order.findByIdAndUpdate(order._id, {
        'notifications.smsSent': true,
        'notifications.smsSentAt': new Date()
      });

      return {
        success: true,
        results,
        message: 'Order notification sent successfully'
      };
    } catch (error) {
      logger.error('Error sending order notification:', error);
      return {
        success: false,
        error: error.message,
        message: 'Failed to send order notification'
      };
    }
  }

  async sendReadyNotification(order) {
    try {
      await this.loadSettings();

      if (!this.enabled) {
        return {
          success: true,
          results: [],
          message: 'SMS disabled by settings'
        };
      }

      const message = this.formatReadyMessage(order);
      const results = [];

      // Send to customer phone if available
      if (order.customer.phone) {
        try {
          const result = await this.client.messages.create({
            body: message,
            from: this.fromNumber,
            to: order.customer.phone
          });
          
          results.push({
            recipient: order.customer.phone,
            type: 'customer',
            success: true,
            messageId: result.sid
          });
          
          logger.info(`Ready SMS sent to customer ${order.customer.phone}: ${result.sid}`);
        } catch (error) {
          results.push({
            recipient: order.customer.phone,
            type: 'customer',
            success: false,
            error: error.message
          });
          
          logger.error(`Failed to send ready SMS to customer:`, error);
        }
      }

      // Also send to restaurant recipients
      for (const recipient of this.recipients) {
        try {
          const restaurantMessage = this.formatRestaurantReadyMessage(order);
          const result = await this.client.messages.create({
            body: restaurantMessage,
            from: this.fromNumber,
            to: recipient
          });
          
          results.push({
            recipient,
            type: 'restaurant',
            success: true,
            messageId: result.sid
          });
        } catch (error) {
          results.push({
            recipient,
            type: 'restaurant',
            success: false,
            error: error.message
          });
        }
      }

      return {
        success: true,
        results,
        message: 'Ready notification sent successfully'
      };
    } catch (error) {
      logger.error('Error sending ready notification:', error);
      return {
        success: false,
        error: error.message,
        message: 'Failed to send ready notification'
      };
    }
  }

  async sendTestMessage(recipient) {
    try {
      await this.loadSettings();

      if (!this.enabled) {
        return {
          success: false,
          message: 'SMS disabled by settings'
        };
      }

      const message = `🧪 GOKOPOS TEST MESAJI\n\nSistem çalışıyor! SMS servisi aktif.\nZaman: ${new Date().toLocaleString('tr-TR')}`;
      
      const result = await this.client.messages.create({
        body: message,
        from: this.fromNumber,
        to: recipient
      });

      logger.info(`Test SMS sent to ${recipient}: ${result.sid}`);
      
      return {
        success: true,
        messageId: result.sid,
        status: result.status,
        message: 'Test message sent successfully'
      };
    } catch (error) {
      logger.error('Error sending test message:', error);
      return {
        success: false,
        error: error.message,
        message: 'Failed to send test message'
      };
    }
  }

  formatOrderMessage(order) {
    const platformEmoji = {
      'yemeksepeti': '🍽️',
      'getir': '🚀',
      'trendyol': '🛒'
    };

    return `
${platformEmoji[order.platform] || '📦'} GOKOPOS - YENİ SİPARİŞ

📋 Sipariş No: ${order.orderId}
🏪 Platform: ${order.platform.toUpperCase()}
🍔 Restoran: ${order.restaurant.name}
👤 Müşteri: ${order.customer.name}
💰 Tutar: ${order.total.toFixed(2)} TL
📞 Tel: ${order.customer.phone}

📝 Not: ${order.notes || 'Yok'}

⏰ Sipariş Zamanı: ${order.orderTime.toLocaleString('tr-TR')}
📍 Adres: ${order.customer.address}

🚀 Hemen hazırlamaya başlayın!
    `.trim();
  }

  formatTemplate(template, order) {
    const safeOrder = order || {};
    const replacements = {
      orderId: safeOrder.orderId || '',
      platform: safeOrder.platform || '',
      total: typeof safeOrder.total === 'number' ? safeOrder.total.toFixed(2) : '0.00',
      customerName: safeOrder.customer?.name || '',
      customerPhone: safeOrder.customer?.phone || '',
      restaurantName: safeOrder.restaurant?.name || ''
    };

    return String(template)
      .replaceAll('{{orderId}}', String(replacements.orderId))
      .replaceAll('{{platform}}', String(replacements.platform))
      .replaceAll('{{total}}', String(replacements.total))
      .replaceAll('{{customerName}}', String(replacements.customerName))
      .replaceAll('{{customerPhone}}', String(replacements.customerPhone))
      .replaceAll('{{restaurantName}}', String(replacements.restaurantName));
  }

  formatReadyMessage(order) {
    return `
✅ GOKOPOS - SİPARİŞİNİZ HAZIR!

📋 Sipariş No: ${order.orderId}
🏪 ${order.restaurant.name}
👤 Sayın ${order.customer.name}

🍔 Siparişiniz hazırlandı ve kuryeye teslim edildi.
🚚 Kurye yolda, en kısa sürede kapınızda olacak!

📞 Siparişle ilgili sorularınız için: ${order.restaurant.phone || 'Restoranı arayın'}

🙏 Afiyet olsun!
    `.trim();
  }

  formatRestaurantReadyMessage(order) {
    return `
✅ GOKOPOS - SİPARİŞ HAZIR

📋 ${order.orderId} hazırlandı ve müşteriye bildirim gönderildi.
🚀 Kurye çağrılabilir.

👤 Müşteri: ${order.customer.name}
📞 Tel: ${order.customer.phone}
💰 Tutar: ${order.total.toFixed(2)} TL
    `.trim();
  }

  async getDeliveryStatus(messageSid) {
    try {
      const message = await this.client.messages(messageSid).fetch();
      return {
        sid: message.sid,
        status: message.status,
        errorCode: message.errorCode,
        errorMessage: message.errorMessage,
        dateCreated: message.dateCreated,
        dateUpdated: message.dateUpdated
      };
    } catch (error) {
      logger.error('Error fetching message status:', error);
      return null;
    }
  }

  validatePhoneNumber(phone) {
    // Basic phone number validation for Turkish numbers
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.startsWith('90') && cleaned.length === 12) {
      return `+${cleaned}`;
    } else if (cleaned.startsWith('5') && cleaned.length === 10) {
      return `+90${cleaned}`;
    }
    return null;
  }
}

module.exports = new SMSService();
