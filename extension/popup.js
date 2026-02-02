// Popup script for Gokopos Extension
class GokoposPopup {
  constructor() {
    this.config = {
      serverUrl: 'http://localhost:5000',
      refreshInterval: 5000
    };
    
    this.status = {
      connected: false,
      platform: null,
      queueLength: 0,
      lastPing: null
    };
    
    this.stats = {
      todayOrders: 0,
      activeOrders: 0
    };
    
    this.init();
  }

  async loadServerUrlFromStorage() {
    try {
      const { serverUrl } = await chrome.storage.sync.get(['serverUrl']);
      const normalized = String(serverUrl || this.config.serverUrl).replace(/\/$/, '');
      this.config.serverUrl = normalized;
    } catch (error) {
      console.error('❌ Failed to load serverUrl from storage:', error);
    }
  }

  async init() {
    console.log('🏪 Gokopos popup initialized');

    await this.loadServerUrlFromStorage();
    
    // Set up event listeners
    this.setupEventListeners();
    
    // Load initial data
    await this.loadStatus();
    await this.loadStats();
    
    // Set up auto-refresh
    this.startAutoRefresh();
  }

  setupEventListeners() {
    // Refresh button
    document.getElementById('refreshBtn').addEventListener('click', async () => {
      await this.refresh();
    });
    
    // Settings button
    document.getElementById('settingsBtn').addEventListener('click', () => {
      chrome.tabs.create({
        url: chrome.runtime.getURL('settings.html')
      });
    });
  }

  async loadStatus() {
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'GET_STATUS'
      });
      
      if (response.success) {
        this.status = response.data;
        this.updateStatusDisplay();
      } else {
        throw new Error(response.message);
      }
    } catch (error) {
      console.error('❌ Failed to load status:', error);
      this.showError('Durum yüklenemedi: ' + error.message);
    }
  }

  async loadStats() {
    try {
      const response = await fetch(`${this.config.serverUrl}/api/orders/stats/today`);
      
      if (response.ok) {
        const data = await response.json();
        
        if (data.success) {
          this.stats = {
            todayOrders: data.data.totalOrders || 0,
            activeOrders: data.data.activeOrders || 0
          };
          this.updateStatsDisplay();
        }
      } else {
        throw new Error(`HTTP ${response.status}`);
      }
    } catch (error) {
      console.error('❌ Failed to load stats:', error);
      // Don't show error for stats, just use defaults
      this.updateStatsDisplay();
    }
  }

  updateStatusDisplay() {
    // Hide loading
    document.getElementById('loading').style.display = 'none';
    document.getElementById('content').style.display = 'block';
    
    // Server status
    const serverStatus = document.getElementById('serverStatus');
    const serverStatusText = document.getElementById('serverStatusText');
    
    if (this.status.connected) {
      serverStatus.className = 'status-indicator status-connected';
      serverStatusText.textContent = 'Bağlı';
    } else {
      serverStatus.className = 'status-indicator status-disconnected';
      serverStatusText.textContent = 'Kesik';
    }
    
    // Platform status
    const platformStatus = document.getElementById('platformStatus');
    const platformStatusText = document.getElementById('platformStatusText');
    
    if (this.status.platform) {
      platformStatus.className = 'status-indicator status-connected';
      platformStatusText.innerHTML = `<span class="platform-badge platform-${this.status.platform}">${this.status.platform}</span>`;
    } else {
      platformStatus.className = 'status-indicator status-warning';
      platformStatusText.textContent = 'Bilinmiyor';
    }
    
    // Queue status
    const queueStatus = document.getElementById('queueStatus');
    const queueStatusText = document.getElementById('queueStatusText');
    
    if (this.status.queueLength > 0) {
      queueStatus.className = 'status-indicator status-warning';
      queueStatusText.textContent = this.status.queueLength;
    } else {
      queueStatus.className = 'status-indicator status-connected';
      queueStatusText.textContent = '0';
    }
  }

  updateStatsDisplay() {
    document.getElementById('todayOrders').textContent = this.stats.todayOrders;
    document.getElementById('activeOrders').textContent = this.stats.activeOrders;
  }

  async refresh() {
    const refreshBtn = document.getElementById('refreshBtn');
    const originalText = refreshBtn.textContent;
    
    try {
      refreshBtn.textContent = 'Yenileniyor...';
      refreshBtn.disabled = true;
      
      await this.loadStatus();
      await this.loadStats();
      
      this.showSuccess('Veriler yenilendi');
    } catch (error) {
      console.error('❌ Refresh failed:', error);
      this.showError('Yenileme başarısız: ' + error.message);
    } finally {
      refreshBtn.textContent = originalText;
      refreshBtn.disabled = false;
    }
  }

  startAutoRefresh() {
    setInterval(async () => {
      try {
        await this.loadStatus();
        await this.loadStats();
      } catch (error) {
        console.error('❌ Auto-refresh failed:', error);
      }
    }, this.config.refreshInterval);
  }

  showError(message) {
    this.showMessage(message, 'error');
  }

  showSuccess(message) {
    this.showMessage(message, 'success');
  }

  showMessage(message, type) {
    const messagesContainer = document.getElementById('messages');
    const messageDiv = document.createElement('div');
    messageDiv.className = type;
    messageDiv.textContent = message;
    
    messagesContainer.appendChild(messageDiv);
    
    // Auto-remove after 3 seconds
    setTimeout(() => {
      if (messageDiv.parentNode) {
        messageDiv.parentNode.removeChild(messageDiv);
      }
    }, 3000);
  }
}

// Initialize popup when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  new GokoposPopup();
});
