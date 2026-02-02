const { ThermalPrinter, PrinterTypes } = require('node-thermal-printer');
const logger = require('../utils/logger');
const Settings = require('../models/Settings');

class PrinterService {
  constructor() {
    this.printer = null;
    this.printerType = process.env.PRINTER_TYPE || 'epson';
    this.interface = process.env.PRINTER_INTERFACE || 'usb';
    this.printerName = process.env.PRINTER_NAME || 'TM-T88V';
    this.host = process.env.PRINTER_HOST || '';
    this.port = Number(process.env.PRINTER_PORT || 9100);
    this.template = '';
    this.isConnected = false;
    this.enabled = process.env.PRINTER_ENABLED !== 'false';
    
    this.initializePrinter();
  }

  getResolvedInterface() {
    const iface = String(this.interface || '').toLowerCase();
    if (iface === 'network' || iface === 'tcp') {
      const host = String(this.host || '').trim();
      const port = Number(this.port || 9100);
      if (!host) return this.interface;
      return `tcp://${host}:${Number.isFinite(port) ? port : 9100}`;
    }
    return this.interface;
  }

  printOrderReceiptFromTemplate(order, template) {
    const safeOrder = order || {};
    const itemsText = Array.isArray(safeOrder.items)
      ? safeOrder.items
          .map((it) => {
            const qty = typeof it?.quantity === 'number' ? it.quantity : 1;
            const name = it?.name || 'Ürün';
            const price = typeof it?.price === 'number' ? it.price : 0;
            return `${qty}x ${name} (${(qty * price).toFixed(2)} TL)`;
          })
          .join('\n')
      : '';

    const replacements = {
      orderId: safeOrder.orderId || '',
      platform: safeOrder.platform || '',
      total: typeof safeOrder.total === 'number' ? safeOrder.total.toFixed(2) : '0.00',
      customerName: safeOrder.customer?.name || '',
      customerPhone: safeOrder.customer?.phone || '',
      customerAddress: safeOrder.customer?.address || '',
      restaurantName: safeOrder.restaurant?.name || '',
      items: itemsText
    };

    const text = String(template)
      .replaceAll('{{orderId}}', String(replacements.orderId))
      .replaceAll('{{platform}}', String(replacements.platform))
      .replaceAll('{{total}}', String(replacements.total))
      .replaceAll('{{customerName}}', String(replacements.customerName))
      .replaceAll('{{customerPhone}}', String(replacements.customerPhone))
      .replaceAll('{{customerAddress}}', String(replacements.customerAddress))
      .replaceAll('{{restaurantName}}', String(replacements.restaurantName))
      .replaceAll('{{items}}', String(replacements.items));

    this.printer.alignLeft();

    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      this.printer.println(line);
    }

    this.printer.cut();
  }

  async loadSettings() {
    try {
      const enabled = await Settings.getValue('printer.enabled', this.enabled);
      const type = await Settings.getValue('printer.type', this.printerType);
      const iface = await Settings.getValue('printer.interface', this.interface);
      const name = await Settings.getValue('printer.name', this.printerName);
      const host = await Settings.getValue('printer.host', this.host);
      const port = await Settings.getValue('printer.port', this.port);
      const template = await Settings.getValue('printer.template', this.template);

      this.enabled = typeof enabled === 'boolean' ? enabled : this.enabled;
      if (typeof type === 'string' && type) this.printerType = type;
      if (typeof iface === 'string' && iface) this.interface = iface;
      if (typeof name === 'string' && name) this.printerName = name;
      if (typeof host === 'string') this.host = host;
      if (typeof port === 'number' && Number.isFinite(port)) this.port = port;
      if (typeof template === 'string') this.template = template;
    } catch (error) {
      logger.warn('Printer settings could not be loaded from DB, using env defaults');
    }
  }

  async initializePrinter() {
    try {
      await this.loadSettings();

      if (!this.enabled) {
        this.printer = null;
        this.isConnected = false;
        logger.info('Printer disabled by settings');
        return;
      }

      const iface = this.getResolvedInterface();

      this.printer = new ThermalPrinter({
        type: PrinterTypes[String(this.printerType || '').toUpperCase()] || this.printerType,
        interface: iface,
        driver: {
          name: this.printerName
        },
        characterSet: 'SLOVENIA',
        removeSpecialCharacters: false,
        lineCharacter: '-',
        options: {
          timeout: 3000
        }
      });

      // Test connection
      const isConnected = await this.printer.isPrinterConnected();
      this.isConnected = isConnected;
      
      if (isConnected) {
        logger.info(`Printer connected: ${this.printerName}`);
      } else {
        logger.warn(`Printer not connected: ${this.printerName}`);
      }
    } catch (error) {
      logger.error('Error initializing printer:', error);
      this.isConnected = false;
    }
  }

  async printOrder(order) {
    if (!this.isConnected) {
      logger.warn('Printer not connected, skipping order print');
      return { success: false, message: 'Printer not connected' };
    }

    try {
      await this.loadSettings();

      if (this.template && String(this.template).trim()) {
        this.printOrderReceiptFromTemplate(order, this.template);
      } else {
        this.printOrderReceipt(order);
      }
      
      const result = await this.printer.execute();
      
      if (result) {
        logger.info(`Order receipt printed: ${order.orderId}`);
        return { success: true, message: 'Order receipt printed successfully' };
      } else {
        logger.error('Failed to print order receipt');
        return { success: false, message: 'Failed to print order receipt' };
      }
    } catch (error) {
      logger.error('Error printing order:', error);
      return { success: false, error: error.message };
    }
  }

  printOrderReceipt(order) {
    const platformEmoji = {
      'yemeksepeti': '🍽️',
      'getir': '🚀',
      'trendyol': '🛒'
    };

    // Header
    this.printer.alignCenter();
    this.printer.setTextSize(1, 1);
    this.printer.println('================================');
    this.printer.println('🏪 GOKOPOS OTOMASYON');
    this.printer.println('================================');
    this.printer.setTextSize(0, 0);
    this.printer.println('');

    // Order Info
    this.printer.alignLeft();
    this.printer.println(`📋 Sipariş No: ${order.orderId}`);
    this.printer.println(`🏪 Platform: ${order.platform.toUpperCase()} ${platformEmoji[order.platform] || '📦'}`);
    this.printer.println(`⏰ Zaman: ${order.orderTime.toLocaleString('tr-TR')}`);
    this.printer.println('');

    // Separator
    this.printer.drawLine();
    this.printer.println('');

    // Customer Info
    this.printer.println('👤 MÜŞTERİ BİLGİLERİ');
    this.printer.println('────────────────────');
    this.printer.println(`Ad: ${order.customer.name}`);
    this.printer.println(`Tel: ${order.customer.phone}`);
    this.printer.println(`Adres: ${order.customer.address}`);
    this.printer.println('');

    // Order Items
    this.printer.println('🍔 SİPARİŞ DETAYLARI');
    this.printer.println('────────────────────');
    
    let itemCount = 0;
    order.items.forEach(item => {
      itemCount++;
      this.printer.println(`${itemCount}. ${item.name}`);
      this.printer.println(`   Adet: ${item.quantity} x ${item.price.toFixed(2)} TL`);
      if (item.notes) {
        this.printer.println(`   Not: ${item.notes}`);
      }
      this.printer.println('');
    });

    // Separator
    this.printer.drawLine();
    this.printer.println('');

    // Total
    this.printer.alignRight();
    this.printer.setTextSize(1, 1);
    this.printer.println(`TOPLAM: ${order.total.toFixed(2)} TL`);
    this.printer.setTextSize(0, 0);
    this.printer.alignLeft();
    this.printer.println('');

    // Payment Info
    this.printer.println(`💳 Ödeme: ${this.getPaymentMethodText(order.paymentMethod)}`);
    this.printer.println(`🚚 Teslimat: ${this.getDeliveryTypeText(order.deliveryType)}`);
    
    if (order.notes) {
      this.printer.println('');
      this.printer.println('📝 NOTLAR');
      this.printer.println('────────────────────');
      this.printer.println(order.notes);
      this.printer.println('');
    }

    // Footer
    this.printer.drawLine();
    this.printer.alignCenter();
    this.printer.println('');
    this.printer.println('✅ Sipariş hazırlandığında');
    this.printer.println('otomatik SMS gönderilecektir');
    this.printer.println('');
    this.printer.println('📞 Destek: 444 0 123');
    this.printer.println('🌐 www.gokopos.com');
    this.printer.println('');
    this.printer.println('================================');
    this.printer.println(`${new Date().toLocaleString('tr-TR')}`);
    this.printer.println('================================');
    this.printer.cut();
  }

  async printTestReceipt() {
    if (!this.isConnected) {
      return { success: false, message: 'Printer not connected' };
    }

    try {
      this.printer.alignCenter();
      this.printer.setTextSize(1, 1);
      this.printer.println('🧪 TEST FIŞİ');
      this.printer.setTextSize(0, 0);
      this.printer.println('');
      this.printer.println('Yazıcı çalışıyor mu?');
      this.printer.println('');
      this.printer.drawLine();
      this.printer.println('');
      this.printer.println('✅ Yazıcı bağlantısı başarılı');
      this.printer.println('✅ Kağıt takılı');
      this.printer.println('✅ Baskı kalitesi iyi');
      this.printer.println('');
      this.printer.drawLine();
      this.printer.println('');
      this.printer.alignCenter();
      this.printer.println(`Test zamanı: ${new Date().toLocaleString('tr-TR')}`);
      this.printer.cut();

      const result = await this.printer.execute();
      
      if (result) {
        logger.info('Test receipt printed successfully');
        return { success: true, message: 'Test receipt printed successfully' };
      } else {
        return { success: false, message: 'Failed to print test receipt' };
      }
    } catch (error) {
      logger.error('Error printing test receipt:', error);
      return { success: false, error: error.message };
    }
  }

  async getPrinterStatus() {
    try {
      if (!this.printer) {
        await this.initializePrinter();
      }

      const isConnected = await this.printer.isPrinterConnected();
      this.isConnected = isConnected;

      return {
        connected: isConnected,
        type: this.printerType,
        interface: this.interface,
        name: this.printerName,
        host: this.host,
        port: this.port
      };
    } catch (error) {
      logger.error('Error checking printer status:', error);
      return {
        connected: false,
        error: error.message
      };
    }
  }

  async listAvailablePrinters() {
    try {
      return [];
    } catch (error) {
      logger.error('Error listing printers:', error);
      return [];
    }
  }

  getPaymentMethodText(method) {
    const methods = {
      'cash': 'Nakit',
      'credit_card': 'Kredi Kartı',
      'digital_wallet': 'Dijital Cüzdan'
    };
    return methods[method] || method;
  }

  getDeliveryTypeText(type) {
    const types = {
      'delivery': 'Teslimat',
      'pickup': 'Gel-Al'
    };
    return types[type] || type;
  }

  async reconnect() {
    try {
      await this.initializePrinter();
      return this.isConnected;
    } catch (error) {
      logger.error('Error reconnecting printer:', error);
      return false;
    }
  }
}

module.exports = new PrinterService();
