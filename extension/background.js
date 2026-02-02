// Background script for Gokopos Chrome Extension
class GokoposExtension {
  constructor() {
    this.config = {
      serverUrl: 'http://localhost:5000',
      pingInterval: 5000, // 5 seconds
      commandCheckInterval: 2000, // 2 seconds
      maxRetries: 3,
      retryDelay: 1000
    };
    
    this.commandQueue = [];
    this.isProcessing = false;
    this.runtimeConfig = null;
    this.lastConfigSyncAt = null;
    this.extensionStatus = {
      connected: false,
      lastPing: null,
      platform: null,
      url: null,
      version: '1.0.0'
    };
    
    this.init();
  }

  async init() {
    console.log('🚀 Gokopos Extension started');

    await this.loadServerUrlFromStorage();
    await this.syncConfig();
    
    // Start ping interval
    this.startPingInterval();
    
    // Start command checking
    this.startCommandCheckInterval();
    
    // Listen for tab updates
    this.setupTabListeners();
    
    // Listen for extension install/update
    this.setupExtensionListeners();
  }

  startPingInterval() {
    setInterval(async () => {
      await this.pingServer();
    }, this.config.pingInterval);
  }

  startCommandCheckInterval() {
    setInterval(async () => {
      await this.checkCommands();
    }, this.config.commandCheckInterval);
  }

  async pingServer() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

      const canSendPlatformPing = Boolean(tab?.url) && this.isSupportedPlatform(tab.url) && this.canRunForPlatform(this.getPlatformFromUrl(tab.url), tab.url);
      const platform = canSendPlatformPing ? this.getPlatformFromUrl(tab.url) : null;
      const url = canSendPlatformPing ? tab.url : null;

      const response = await fetch(`${this.config.serverUrl}/api/extension/ping`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          platform,
          version: this.extensionStatus.version,
          url
        })
      });

      if (response.ok) {
        const data = await response.json();
        this.applyConfigFromResponse(data);
        this.extensionStatus.connected = true;
        this.extensionStatus.lastPing = new Date().toISOString();
        this.extensionStatus.platform = platform;
        this.extensionStatus.url = url;
      } else {
        throw new Error(`HTTP ${response.status}`);
      }
    } catch (error) {
      console.error('❌ Ping failed:', error.message);
      this.extensionStatus.connected = false;
    }
  }

  async callCourier(command) {
    const { orderId, platform } = command;

    try {
      const tabs = await chrome.tabs.query({});
      const targetTab = tabs.find(tab => {
        if (!tab?.url) return false;
        if (!this.isSupportedPlatform(tab.url)) return false;
        if (this.getPlatformFromUrl(tab.url) !== platform) return false;
        const writeUrl = this.getPlatformWriteUrl(platform);
        if (!writeUrl) return false;
        return this.urlStartsWith(tab.url, writeUrl);
      });

      if (targetTab) {
        const response = await chrome.tabs.sendMessage(targetTab.id, {
          type: 'CALL_COURIER',
          orderId: orderId
        });

        if (response && response.success) {
          console.log(`✅ Courier called for ${orderId} on ${platform}`);
        } else {
          throw new Error(response?.message || 'Content script failed');
        }
      } else {
        throw new Error(`No tab found for platform: ${platform}`);
      }
    } catch (error) {
      console.error(`❌ Failed to call courier:`, error);
    }
  }

  async markOrderDelivered(command) {
    const { orderId, platform } = command;

    try {
      const tabs = await chrome.tabs.query({});
      const targetTab = tabs.find(tab => {
        if (!tab?.url) return false;
        if (!this.isSupportedPlatform(tab.url)) return false;
        if (this.getPlatformFromUrl(tab.url) !== platform) return false;
        const writeUrl = this.getPlatformWriteUrl(platform);
        if (!writeUrl) return false;
        return this.urlStartsWith(tab.url, writeUrl);
      });

      if (targetTab) {
        const response = await chrome.tabs.sendMessage(targetTab.id, {
          type: 'MARK_ORDER_DELIVERED',
          orderId: orderId
        });

        if (response && response.success) {
          console.log(`✅ Order ${orderId} marked as delivered on ${platform}`);
        } else {
          throw new Error(response?.message || 'Content script failed');
        }
      } else {
        throw new Error(`No tab found for platform: ${platform}`);
      }
    } catch (error) {
      console.error(`❌ Failed to mark order delivered:`, error);
    }
  }

  async checkCommands() {
    if (this.isProcessing) return;
    
    try {
      this.isProcessing = true;
      
      const response = await fetch(`${this.config.serverUrl}/api/extension/commands`);
      
      if (response.ok) {
        const data = await response.json();
        
        if (data.success && data.data && data.data.length > 0) {
          console.log(`📋 Received ${data.data.length} commands`);
          
          for (const command of data.data) {
            await this.processCommand(command);
          }
        }
      }
    } catch (error) {
      console.error('❌ Command check failed:', error.message);
    } finally {
      this.isProcessing = false;
    }
  }

  async processCommand(command) {
    try {
      console.log(`🔄 Processing command:`, command);

      if (!this.isExtensionEnabled()) {
        return;
      }
      
      switch (command.type) {
        case 'MARK_ORDER_READY':
          await this.markOrderReady(command);
          break;
        case 'CANCEL_ORDER':
          await this.cancelOrder(command);
          break;
        case 'CALL_COURIER':
          await this.callCourier(command);
          break;
        case 'MARK_ORDER_DELIVERED':
          await this.markOrderDelivered(command);
          break;
        default:
          console.warn(`⚠️ Unknown command type: ${command.type}`);
      }
    } catch (error) {
      console.error(`❌ Command processing failed:`, error);
    }
  }

  async markOrderReady(command) {
    const { orderId, platform } = command;
    
    try {
      // Find the tab for the platform
      const tabs = await chrome.tabs.query({});
      const targetTab = tabs.find(tab => {
        if (!tab?.url) return false;
        if (!this.isSupportedPlatform(tab.url)) return false;
        if (this.getPlatformFromUrl(tab.url) !== platform) return false;
        const writeUrl = this.getPlatformWriteUrl(platform);
        if (!writeUrl) return false;
        return this.urlStartsWith(tab.url, writeUrl);
      });
      
      if (targetTab) {
        // Send message to content script
        const response = await chrome.tabs.sendMessage(targetTab.id, {
          type: 'MARK_ORDER_READY',
          orderId: orderId
        });
        
        if (response && response.success) {
          console.log(`✅ Order ${orderId} marked as ready on ${platform}`);
        } else {
          throw new Error(response?.message || 'Content script failed');
        }
      } else {
        throw new Error(`No tab found for platform: ${platform}`);
      }
    } catch (error) {
      console.error(`❌ Failed to mark order ready:`, error);
    }
  }

  async cancelOrder(command) {
    const { orderId, platform, reason } = command;
    
    try {
      // Find the tab for the platform
      const tabs = await chrome.tabs.query({});
      const targetTab = tabs.find(tab => {
        if (!tab?.url) return false;
        if (!this.isSupportedPlatform(tab.url)) return false;
        if (this.getPlatformFromUrl(tab.url) !== platform) return false;
        const writeUrl = this.getPlatformWriteUrl(platform);
        if (!writeUrl) return false;
        return this.urlStartsWith(tab.url, writeUrl);
      });
      
      if (targetTab) {
        // Send message to content script
        const response = await chrome.tabs.sendMessage(targetTab.id, {
          type: 'CANCEL_ORDER',
          orderId: orderId,
          reason: reason
        });
        
        if (response && response.success) {
          console.log(`✅ Order ${orderId} cancelled on ${platform}`);
        } else {
          throw new Error(response?.message || 'Content script failed');
        }
      } else {
        throw new Error(`No tab found for platform: ${platform}`);
      }
    } catch (error) {
      console.error(`❌ Failed to cancel order:`, error);
    }
  }

  setupTabListeners() {
    // Listen for tab updates
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (changeInfo.status === 'complete' && tab.url) {
        if (this.isSupportedPlatform(tab.url)) {
          console.log(`🌐 Platform detected: ${this.getPlatformFromUrl(tab.url)}`);
        }
      }
    });

    // Listen for tab activation
    chrome.tabs.onActivated.addListener(async (activeInfo) => {
      try {
        const tab = await chrome.tabs.get(activeInfo.tabId);
        if (tab.url && this.isSupportedPlatform(tab.url)) {
          this.extensionStatus.platform = this.getPlatformFromUrl(tab.url);
          this.extensionStatus.url = tab.url;
        }
      } catch (error) {
        console.error('Tab activation error:', error);
      }
    });
  }

  setupExtensionListeners() {
    // Extension install
    chrome.runtime.onInstalled.addListener((details) => {
      console.log(`📦 Extension ${details.reason}`);
      
      if (details.reason === 'install') {
        console.log('🎉 Gokopos Extension installed!');
      } else if (details.reason === 'update') {
        console.log('🔄 Gokopos Extension updated!');
      }
    });

    // Extension startup
    chrome.runtime.onStartup.addListener(() => {
      console.log('🚀 Gokopos Extension started');
    });

    // Listen for messages from popup or content scripts
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      this.handleMessage(message, sender, sendResponse);
      return true; // Keep the message channel open for async response
    });
  }

  async handleMessage(message, sender, sendResponse) {
    try {
      switch (message.type) {
        case 'GET_STATUS':
          sendResponse({
            success: true,
            data: this.extensionStatus
          });
          break;

        case 'CONFIG_UPDATED':
          await this.loadServerUrlFromStorage();
          await this.syncConfig();
          sendResponse({ success: true });
          break;
          
        case 'SYNC_ORDERS':
          await this.syncOrders(message.orders, message.platform, sender);
          sendResponse({ success: true });
          break;
          
        case 'GET_SELECTORS':
          const selectors = await this.getSelectors(message.platform);
          sendResponse({
            success: true,
            data: selectors
          });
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

  async syncOrders(orders, platform, sender) {
    try {
      if (!this.isExtensionEnabled()) {
        return;
      }

      const senderUrl = sender?.tab?.url;
      const readUrl = this.getPlatformReadUrl(platform);
      if (!senderUrl || !readUrl || !this.urlStartsWith(senderUrl, readUrl)) {
        return;
      }

      const response = await fetch(`${this.config.serverUrl}/api/extension/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          orders,
          platform
        })
      });

      if (response.ok) {
        const data = await response.json();
        console.log(`✅ Synced ${orders.length} orders for ${platform}`);
        return data;
      } else {
        throw new Error(`HTTP ${response.status}`);
      }
    } catch (error) {
      console.error('❌ Order sync failed:', error);
      throw error;
    }
  }

  async getSelectors(platform) {
    try {
      const response = await fetch(`${this.config.serverUrl}/api/extension/selectors/${platform}`);
      
      if (response.ok) {
        const data = await response.json();
        return data.data;
      } else {
        throw new Error(`HTTP ${response.status}`);
      }
    } catch (error) {
      console.error('❌ Get selectors failed:', error);
      throw error;
    }
  }

  isSupportedPlatform(url) {
    const supportedPlatforms = [
      'yemeksepeti.com',
      'getir.com',
      'trendyol.com'
    ];
    
    return supportedPlatforms.some(platform => url.includes(platform));
  }

  getPlatformFromUrl(url) {
    if (url.includes('yemeksepeti.com')) return 'yemeksepeti';
    if (url.includes('getir.com')) return 'getir';
    if (url.includes('trendyol.com')) return 'trendyol';
    return null;
  }

  async loadServerUrlFromStorage() {
    try {
      const { serverUrl } = await chrome.storage.sync.get(['serverUrl']);
      const normalized = String(serverUrl || this.config.serverUrl).replace(/\/$/, '');
      this.config.serverUrl = normalized;
    } catch (error) {
      console.error('❌ Failed to load serverUrl from storage:', error.message);
    }
  }

  async syncConfig() {
    try {
      const response = await fetch(`${this.config.serverUrl}/api/extension/config`);
      if (!response.ok) return;
      const data = await response.json();
      if (data?.success && data?.data) {
        this.runtimeConfig = data.data;
        this.lastConfigSyncAt = new Date().toISOString();
      }
    } catch (error) {
      console.error('❌ Config sync failed:', error.message);
    }
  }

  applyConfigFromResponse(payload) {
    const config = payload?.data?.config;
    if (config && typeof config === 'object') {
      this.runtimeConfig = config;
      this.lastConfigSyncAt = new Date().toISOString();
    }
  }

  isExtensionEnabled() {
    const enabled = this.runtimeConfig?.enabled;
    return enabled !== false;
  }

  canRunForPlatform(platform, url) {
    if (!this.isExtensionEnabled()) return false;
    if (!platform || !url) return false;

    const readUrl = this.getPlatformReadUrl(platform);
    const writeUrl = this.getPlatformWriteUrl(platform);

    if (readUrl && this.urlStartsWith(url, readUrl)) return true;
    if (writeUrl && this.urlStartsWith(url, writeUrl)) return true;
    return false;
  }

  getPlatformReadUrl(platform) {
    const value = this.runtimeConfig?.platforms?.[platform]?.readUrl;
    return value ? String(value) : null;
  }

  getPlatformWriteUrl(platform) {
    const value = this.runtimeConfig?.platforms?.[platform]?.writeUrl;
    return value ? String(value) : null;
  }

  urlStartsWith(currentUrl, expectedPrefix) {
    try {
      const current = new URL(String(currentUrl));
      const expected = new URL(String(expectedPrefix));

      if (current.origin !== expected.origin) return false;

      const currentPath = current.pathname || '/';
      const expectedPath = expected.pathname || '/';

      return currentPath.startsWith(expectedPath);
    } catch {
      return false;
    }
  }
}

// Initialize the extension
const gokopos = new GokoposExtension();
