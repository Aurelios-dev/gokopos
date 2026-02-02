// Content script for YemekSepeti integration
class YemeksepetiIntegration {
  constructor() {
    this.platform = 'yemeksepeti';
    this.selectors = {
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
    };
    
    this.processedOrders = new Set();
    this.isScanning = false;
    
    this.init();
  }

  async init() {
    console.log('🍽️ YemekSepeti integration started');
    
    // Wait for page to load
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => this.startScanning());
    } else {
      this.startScanning();
    }
    
    // Listen for messages from background script
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      this.handleMessage(message, sender, sendResponse);
      return true;
    });
    
    // Observe DOM changes
    this.observeChanges();
  }

  startScanning() {
    console.log('🔍 Starting order scanning...');
    
    // Initial scan
    this.scanForOrders();
    
    // Set up periodic scanning
    setInterval(() => {
      this.scanForOrders();
    }, 5000); // Scan every 5 seconds
  }

  scanForOrders() {
    if (this.isScanning) return;
    
    this.isScanning = true;
    
    try {
      const orderCards = document.querySelectorAll(this.selectors.orderCards);
      const newOrders = [];
      
      orderCards.forEach(card => {
        try {
          const orderData = this.extractOrderData(card);
          
          if (orderData && !this.processedOrders.has(orderData.orderId)) {
            newOrders.push(orderData);
            this.processedOrders.add(orderData.orderId);
            
            // Mark card as processed
            card.dataset.gokoposProcessed = 'true';
            card.classList.add('gokopos-processed');
          }
        } catch (error) {
          console.error('Error extracting order data:', error);
        }
      });
      
      if (newOrders.length > 0) {
        console.log(`📦 Found ${newOrders.length} new orders`);
        this.syncOrders(newOrders);
      }
    } catch (error) {
      console.error('Error scanning orders:', error);
    } finally {
      this.isScanning = false;
    }
  }

  extractOrderData(card) {
    try {
      // Extract order ID
      const orderIdElement = card.querySelector(this.selectors.orderId);
      const orderId = orderIdElement?.textContent?.trim();
      
      if (!orderId) {
        console.warn('No order ID found');
        return null;
      }
      
      // Extract customer name
      const customerNameElement = card.querySelector(this.selectors.customerName);
      const customerName = customerNameElement?.textContent?.trim() || 'Bilinmeyen Müşteri';
      
      // Extract restaurant name
      const restaurantNameElement = card.querySelector(this.selectors.restaurantName);
      const restaurantName = restaurantNameElement?.textContent?.trim() || 'Restoran';
      
      // Extract items
      const items = this.extractItems(card);
      
      // Extract total
      const totalElement = card.querySelector(this.selectors.total);
      const totalText = totalElement?.textContent?.trim();
      const total = this.parseAmount(totalText);
      
      // Extract address
      const addressElement = card.querySelector(this.selectors.address);
      const address = addressElement?.textContent?.trim() || 'Adres belirtilmemiş';
      
      // Extract phone
      const phoneElement = card.querySelector(this.selectors.phone);
      const phone = phoneElement?.textContent?.trim() || '';
      
      // Determine status
      const status = this.determineOrderStatus(card);
      
      return {
        orderId: orderId,
        platform: this.platform,
        customer: {
          name: customerName,
          phone: phone,
          address: address
        },
        restaurant: {
          name: restaurantName
        },
        items: items,
        total: total,
        status: status,
        orderTime: new Date().toISOString(),
        estimatedTime: 30,
        paymentMethod: 'cash',
        deliveryType: 'delivery',
        platformData: {
          rawOrderData: card.outerHTML,
          platformOrderId: orderId
        }
      };
    } catch (error) {
      console.error('Error extracting order data:', error);
      return null;
    }
  }

  extractItems(card) {
    const items = [];
    const itemElements = card.querySelectorAll(this.selectors.items);
    
    itemElements.forEach(itemElement => {
      try {
        const name = itemElement.querySelector('.item-name, .product-name')?.textContent?.trim() || 'Ürün';
        const quantityText = itemElement.querySelector('.item-quantity, .quantity')?.textContent?.trim() || '1';
        const quantity = parseInt(quantityText) || 1;
        const priceText = itemElement.querySelector('.item-price, .price')?.textContent?.trim() || '0';
        const price = this.parseAmount(priceText);
        
        items.push({
          name: name,
          quantity: quantity,
          price: price,
          notes: ''
        });
      } catch (error) {
        console.error('Error extracting item:', error);
      }
    });
    
    return items;
  }

  parseAmount(text) {
    if (!text) return 0;
    
    // Remove currency symbols and whitespace
    const cleanText = text.replace(/[^\d.,]/g, '').replace(',', '.');
    const amount = parseFloat(cleanText);
    
    return isNaN(amount) ? 0 : amount;
  }

  determineOrderStatus(card) {
    // Check for status indicators
    if (card.querySelector('.status-ready, .ready')) return 'ready';
    if (card.querySelector('.status-preparing, .preparing')) return 'preparing';
    if (card.querySelector('.status-delivered, .delivered')) return 'delivered';
    if (card.querySelector('.status-cancelled, .cancelled')) return 'cancelled';
    
    // Default to pending
    return 'pending';
  }

  async syncOrders(orders) {
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'SYNC_ORDERS',
        orders: orders,
        platform: this.platform
      });
      
      if (response.success) {
        console.log(`✅ Synced ${orders.length} orders`);
      } else {
        console.error('❌ Failed to sync orders:', response.message);
      }
    } catch (error) {
      console.error('❌ Error syncing orders:', error);
    }
  }

  async handleMessage(message, sender, sendResponse) {
    try {
      switch (message.type) {
        case 'MARK_ORDER_READY':
          await this.markOrderReady(message.orderId);
          sendResponse({ success: true });
          break;
          
        case 'CANCEL_ORDER':
          await this.cancelOrder(message.orderId, message.reason);
          sendResponse({ success: true });
          break;

        case 'CALL_COURIER':
          await this.callCourier(message.orderId);
          sendResponse({ success: true });
          break;

        case 'MARK_ORDER_DELIVERED':
          await this.markOrderDelivered(message.orderId);
          sendResponse({ success: true });
          break;
          
        default:
          sendResponse({
            success: false,
            message: `Unknown message type: ${message.type}`
          });
      }
    } catch (error) {
      sendResponse({
        success: false,
        message: error.message
      });
    }
  }

  async markOrderReady(orderId) {
    try {
      // Find the order card
      const orderCards = document.querySelectorAll(this.selectors.orderCards);
      let targetCard = null;
      
      for (const card of orderCards) {
        const orderIdElement = card.querySelector(this.selectors.orderId);
        if (orderIdElement?.textContent?.trim() === orderId) {
          targetCard = card;
          break;
        }
      }
      
      if (!targetCard) {
        throw new Error(`Order ${orderId} not found`);
      }
      
      // Find and click the ready button
      const readyButton = targetCard.querySelector(this.selectors.readyButton);
      if (!readyButton) {
        throw new Error('Ready button not found');
      }
      
      readyButton.click();
      
      // Wait for the action to complete
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      console.log(`✅ Order ${orderId} marked as ready`);
      
    } catch (error) {
      console.error(`❌ Failed to mark order ready:`, error);
      throw error;
    }
  }

  async cancelOrder(orderId, reason) {
    try {
      // Find the order card
      const orderCards = document.querySelectorAll(this.selectors.orderCards);
      let targetCard = null;
      
      for (const card of orderCards) {
        const orderIdElement = card.querySelector(this.selectors.orderId);
        if (orderIdElement?.textContent?.trim() === orderId) {
          targetCard = card;
          break;
        }
      }
      
      if (!targetCard) {
        throw new Error(`Order ${orderId} not found`);
      }
      
      // Find and click the cancel button
      const cancelButton = targetCard.querySelector(this.selectors.cancelButton);
      if (!cancelButton) {
        throw new Error('Cancel button not found');
      }
      
      cancelButton.click();
      
      // Wait for confirmation dialog
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Handle confirmation if needed
      const confirmButton = document.querySelector('.confirm-cancel, .yes-btn');
      if (confirmButton) {
        confirmButton.click();
      }
      
      // Wait for the action to complete
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      console.log(`✅ Order ${orderId} cancelled`);
      
    } catch (error) {
      console.error(`❌ Failed to cancel order:`, error);
      throw error;
    }
  }

  async callCourier(orderId) {
    try {
      const orderCards = document.querySelectorAll(this.selectors.orderCards);
      let targetCard = null;

      for (const card of orderCards) {
        const orderIdElement = card.querySelector(this.selectors.orderId);
        if (orderIdElement?.textContent?.trim() === orderId) {
          targetCard = card;
          break;
        }
      }

      if (!targetCard) {
        throw new Error(`Order ${orderId} not found`);
      }

      const candidates = Array.from(targetCard.querySelectorAll('button, [role="button"], a'));
      const btn = candidates.find((el) => {
        const t = (el.textContent || '').toLowerCase();
        return t.includes('kurye') || t.includes('courier') || t.includes('çağır') || t.includes('cagir') || t.includes('yola');
      });

      if (!btn) {
        throw new Error('Courier button not found');
      }

      btn.click();

      await new Promise(resolve => setTimeout(resolve, 500));

      const confirmCandidates = Array.from(document.querySelectorAll('button, [role="button"], a'));
      const confirmBtn = confirmCandidates.find((el) => {
        const t = (el.textContent || '').toLowerCase();
        return t === 'evet' || t.includes('onay') || t.includes('tamam') || t.includes('yes');
      });
      if (confirmBtn) confirmBtn.click();

      await new Promise(resolve => setTimeout(resolve, 800));
      console.log(`✅ Courier called for ${orderId}`);
    } catch (error) {
      console.error(`❌ Failed to call courier:`, error);
      throw error;
    }
  }

  async markOrderDelivered(orderId) {
    try {
      const orderCards = document.querySelectorAll(this.selectors.orderCards);
      let targetCard = null;

      for (const card of orderCards) {
        const orderIdElement = card.querySelector(this.selectors.orderId);
        if (orderIdElement?.textContent?.trim() === orderId) {
          targetCard = card;
          break;
        }
      }

      if (!targetCard) {
        throw new Error(`Order ${orderId} not found`);
      }

      const candidates = Array.from(targetCard.querySelectorAll('button, [role="button"], a'));
      const btn = candidates.find((el) => {
        const t = (el.textContent || '').toLowerCase();
        return t.includes('teslim') || t.includes('delivered') || t.includes('tamamla') || t.includes('complete');
      });

      if (!btn) {
        throw new Error('Delivered button not found');
      }

      btn.click();

      await new Promise(resolve => setTimeout(resolve, 500));

      const confirmCandidates = Array.from(document.querySelectorAll('button, [role="button"], a'));
      const confirmBtn = confirmCandidates.find((el) => {
        const t = (el.textContent || '').toLowerCase();
        return t === 'evet' || t.includes('onay') || t.includes('tamam') || t.includes('yes');
      });
      if (confirmBtn) confirmBtn.click();

      await new Promise(resolve => setTimeout(resolve, 800));
      console.log(`✅ Order ${orderId} marked as delivered`);
    } catch (error) {
      console.error(`❌ Failed to mark order delivered:`, error);
      throw error;
    }
  }

  observeChanges() {
    const observer = new MutationObserver((mutations) => {
      let shouldScan = false;
      
      mutations.forEach((mutation) => {
        if (mutation.type === 'childList') {
          // Check if new order cards were added
          mutation.addedNodes.forEach((node) => {
            if (node.nodeType === Node.ELEMENT_NODE) {
              if (node.matches && node.matches(this.selectors.orderCards)) {
                shouldScan = true;
              } else if (node.querySelector) {
                const orderCards = node.querySelectorAll(this.selectors.orderCards);
                if (orderCards.length > 0) {
                  shouldScan = true;
                }
              }
            }
          });
        }
      });
      
      if (shouldScan) {
        setTimeout(() => this.scanForOrders(), 1000);
      }
    });
    
    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }
}

// Initialize the integration
const yemeksepetiIntegration = new YemeksepetiIntegration();
