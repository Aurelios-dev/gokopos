// Content script for Getir integration
class GetirIntegration {
  constructor() {
    this.platform = 'getir';
    this.selectors = {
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
    };
    
    this.processedOrders = new Set();
    this.isScanning = false;
    
    this.init();
  }

  async init() {
    console.log('🚀 Getir integration started');
    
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
      // Extract order ID - Getir uses different patterns
      let orderId = null;
      
      // Try multiple selectors for order ID
      const orderIdSelectors = [
        '.order-number',
        '.order-id',
        '[class*="order-id"]',
        '[data-testid="order-id"]',
        '.tracking-number'
      ];
      
      for (const selector of orderIdSelectors) {
        const element = card.querySelector(selector);
        if (element) {
          orderId = element.textContent?.trim();
          if (orderId) break;
        }
      }
      
      // If still not found, try to extract from text content
      if (!orderId) {
        const textContent = card.textContent;
        const orderMatch = textContent.match(/(?:Sipariş|Order)[\s:#]*([A-Z0-9-]+)/i);
        if (orderMatch) {
          orderId = orderMatch[1];
        }
      }
      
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
        orderId: `GR-${orderId}`,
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
        estimatedTime: 25,
        paymentMethod: 'digital_wallet',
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
    // Check for status indicators specific to Getir
    if (card.querySelector('.status-ready, .ready, [data-testid="status-ready"]')) return 'ready';
    if (card.querySelector('.status-preparing, .preparing, [data-testid="status-preparing"]')) return 'preparing';
    if (card.querySelector('.status-delivered, .delivered, [data-testid="status-delivered"]')) return 'delivered';
    if (card.querySelector('.status-cancelled, .cancelled, [data-testid="status-cancelled"]')) return 'cancelled';
    
    // Check for specific Getir status classes
    if (card.querySelector('.preparing-order')) return 'preparing';
    if (card.querySelector('.ready-for-pickup')) return 'ready';
    if (card.querySelector('.order-delivered')) return 'delivered';
    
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
      // Extract the actual order ID without platform prefix
      const actualOrderId = orderId.replace('GR-', '');
      
      // Find the order card
      const orderCards = document.querySelectorAll(this.selectors.orderCards);
      let targetCard = null;
      
      for (const card of orderCards) {
        const orderIdElement = card.querySelector(this.selectors.orderId);
        const cardOrderId = orderIdElement?.textContent?.trim();
        
        if (cardOrderId === actualOrderId || cardOrderId === orderId) {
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
        // Try alternative selectors for Getir
        const alternativeSelectors = [
          '[data-testid="ready-btn"]',
          '.mark-as-ready',
          '.ready-action',
          'button:contains("Hazır")',
          'button:contains("Ready")'
        ];
        
        for (const selector of alternativeSelectors) {
          const button = targetCard.querySelector(selector);
          if (button) {
            button.click();
            break;
          }
        }
        
        if (!readyButton && !alternativeSelectors.some(s => targetCard.querySelector(s))) {
          throw new Error('Ready button not found');
        }
      } else {
        readyButton.click();
      }
      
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
      // Extract the actual order ID without platform prefix
      const actualOrderId = orderId.replace('GR-', '');
      
      // Find the order card
      const orderCards = document.querySelectorAll(this.selectors.orderCards);
      let targetCard = null;
      
      for (const card of orderCards) {
        const orderIdElement = card.querySelector(this.selectors.orderId);
        const cardOrderId = orderIdElement?.textContent?.trim();
        
        if (cardOrderId === actualOrderId || cardOrderId === orderId) {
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
        // Try alternative selectors for Getir
        const alternativeSelectors = [
          '[data-testid="cancel-btn"]',
          '.cancel-order',
          '.cancel-action',
          'button:contains("İptal")',
          'button:contains("Cancel")'
        ];
        
        for (const selector of alternativeSelectors) {
          const button = targetCard.querySelector(selector);
          if (button) {
            button.click();
            break;
          }
        }
        
        if (!cancelButton && !alternativeSelectors.some(s => targetCard.querySelector(s))) {
          throw new Error('Cancel button not found');
        }
      } else {
        cancelButton.click();
      }
      
      // Wait for confirmation dialog
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Handle confirmation if needed
      const confirmButton = document.querySelector('.confirm-cancel, .yes-btn, [data-testid="confirm-cancel"]');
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
      const actualOrderId = String(orderId || '').replace('GR-', '');

      const orderCards = document.querySelectorAll(this.selectors.orderCards);
      let targetCard = null;

      for (const card of orderCards) {
        const orderIdElement = card.querySelector(this.selectors.orderId);
        const cardOrderId = orderIdElement?.textContent?.trim();
        if (cardOrderId === actualOrderId || cardOrderId === orderId) {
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
      const actualOrderId = String(orderId || '').replace('GR-', '');

      const orderCards = document.querySelectorAll(this.selectors.orderCards);
      let targetCard = null;

      for (const card of orderCards) {
        const orderIdElement = card.querySelector(this.selectors.orderId);
        const cardOrderId = orderIdElement?.textContent?.trim();
        if (cardOrderId === actualOrderId || cardOrderId === orderId) {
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
const getirIntegration = new GetirIntegration();
