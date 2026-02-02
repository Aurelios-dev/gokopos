class GokoposExtensionSettings {
  constructor() {
    this.defaultServerUrl = 'http://localhost:5000';

    this.el = {
      serverUrl: document.getElementById('serverUrl'),
      testBtn: document.getElementById('testBtn'),
      reloadBtn: document.getElementById('reloadBtn'),

      extensionEnabled: document.getElementById('extensionEnabled'),
      extensionEnabledText: document.getElementById('extensionEnabledText'),
      panelUrl: document.getElementById('panelUrl'),

      yemeksepetiReadUrl: document.getElementById('yemeksepetiReadUrl'),
      yemeksepetiWriteUrl: document.getElementById('yemeksepetiWriteUrl'),
      getirReadUrl: document.getElementById('getirReadUrl'),
      getirWriteUrl: document.getElementById('getirWriteUrl'),
      trendyolReadUrl: document.getElementById('trendyolReadUrl'),
      trendyolWriteUrl: document.getElementById('trendyolWriteUrl'),

      saveBtn: document.getElementById('saveBtn'),
      loadFromServerBtn: document.getElementById('loadFromServerBtn'),

      connectionBadge: document.getElementById('connectionBadge'),
      connectionDot: document.getElementById('connectionDot'),
      connectionText: document.getElementById('connectionText'),

      configuredBadge: document.getElementById('configuredBadge'),
      configuredDot: document.getElementById('configuredDot'),
      configuredText: document.getElementById('configuredText'),

      message: document.getElementById('message')
    };

    this.init();
  }

  async init() {
    this.bind();
    await this.loadLocal();
    await this.refreshFromServer();
  }

  bind() {
    this.el.extensionEnabled.addEventListener('change', () => {
      this.el.extensionEnabledText.textContent = this.el.extensionEnabled.checked ? 'Aktif' : 'Pasif';
    });

    this.el.testBtn.addEventListener('click', async () => {
      await this.testConnection();
    });

    this.el.reloadBtn.addEventListener('click', async () => {
      await this.loadLocal();
      await this.refreshFromServer();
    });

    this.el.loadFromServerBtn.addEventListener('click', async () => {
      await this.refreshFromServer();
    });

    this.el.saveBtn.addEventListener('click', async () => {
      await this.save();
    });
  }

  async getStorage(keys) {
    return await chrome.storage.sync.get(keys);
  }

  async setStorage(obj) {
    await chrome.storage.sync.set(obj);
  }

  async loadLocal() {
    const { serverUrl } = await this.getStorage(['serverUrl']);
    this.el.serverUrl.value = serverUrl || this.defaultServerUrl;
  }

  getServerBase() {
    return String(this.el.serverUrl.value || this.defaultServerUrl).replace(/\/$/, '');
  }

  setConnectionStatus(state, text) {
    if (state === 'ok') {
      this.el.connectionDot.className = 'dot ok';
      this.el.connectionText.textContent = text || 'Bağlı';
      return;
    }

    if (state === 'bad') {
      this.el.connectionDot.className = 'dot bad';
      this.el.connectionText.textContent = text || 'Kesik';
      return;
    }

    this.el.connectionDot.className = 'dot';
    this.el.connectionText.textContent = text || 'Kontrol ediliyor...';
  }

  setConfigured(configured) {
    if (configured) {
      this.el.configuredDot.className = 'dot ok';
      this.el.configuredText.textContent = 'Yapılandırıldı';
      return;
    }

    this.el.configuredDot.className = 'dot';
    this.el.configuredText.textContent = 'Eksik';
  }

  showMessage(type, text) {
    this.el.message.style.display = 'block';
    this.el.message.className = `message ${type}`;
    this.el.message.textContent = text;
  }

  hideMessage() {
    this.el.message.style.display = 'none';
    this.el.message.textContent = '';
  }

  normalizeUrlInput(value) {
    const v = String(value || '').trim();
    return v ? v : '';
  }

  async testConnection() {
    this.hideMessage();
    this.setConnectionStatus(null, 'Kontrol ediliyor...');

    try {
      const base = this.getServerBase();
      const response = await fetch(`${base}/api/health`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      this.setConnectionStatus('ok', 'Bağlı');
      return true;
    } catch (error) {
      this.setConnectionStatus('bad', 'Kesik');
      this.showMessage('error', `Sunucuya bağlanılamadı: ${error.message}`);
      return false;
    }
  }

  applyConfigToUI(config) {
    this.el.extensionEnabled.checked = config?.enabled !== false;
    this.el.extensionEnabledText.textContent = this.el.extensionEnabled.checked ? 'Aktif' : 'Pasif';

    this.el.panelUrl.value = this.normalizeUrlInput(config?.panelUrl);

    this.el.yemeksepetiReadUrl.value = this.normalizeUrlInput(config?.platforms?.yemeksepeti?.readUrl);
    this.el.yemeksepetiWriteUrl.value = this.normalizeUrlInput(config?.platforms?.yemeksepeti?.writeUrl);
    this.el.getirReadUrl.value = this.normalizeUrlInput(config?.platforms?.getir?.readUrl);
    this.el.getirWriteUrl.value = this.normalizeUrlInput(config?.platforms?.getir?.writeUrl);
    this.el.trendyolReadUrl.value = this.normalizeUrlInput(config?.platforms?.trendyol?.readUrl);
    this.el.trendyolWriteUrl.value = this.normalizeUrlInput(config?.platforms?.trendyol?.writeUrl);

    this.setConfigured(Boolean(config?.configured));
  }

  collectSettingsPayload() {
    return [
      {
        key: 'extension.enabled',
        category: 'extension',
        description: 'Chrome extension aktif mi',
        value: Boolean(this.el.extensionEnabled.checked)
      },
      {
        key: 'extension.panelUrl',
        category: 'extension',
        description: 'Panel URL (opsiyonel)',
        value: this.normalizeUrlInput(this.el.panelUrl.value)
      },
      {
        key: 'extension.yemeksepeti.readUrl',
        category: 'extension',
        description: 'Yemeksepeti okuma linki',
        value: this.normalizeUrlInput(this.el.yemeksepetiReadUrl.value)
      },
      {
        key: 'extension.yemeksepeti.writeUrl',
        category: 'extension',
        description: 'Yemeksepeti yazma linki',
        value: this.normalizeUrlInput(this.el.yemeksepetiWriteUrl.value)
      },
      {
        key: 'extension.getir.readUrl',
        category: 'extension',
        description: 'Getir okuma linki',
        value: this.normalizeUrlInput(this.el.getirReadUrl.value)
      },
      {
        key: 'extension.getir.writeUrl',
        category: 'extension',
        description: 'Getir yazma linki',
        value: this.normalizeUrlInput(this.el.getirWriteUrl.value)
      },
      {
        key: 'extension.trendyol.readUrl',
        category: 'extension',
        description: 'Trendyol okuma linki',
        value: this.normalizeUrlInput(this.el.trendyolReadUrl.value)
      },
      {
        key: 'extension.trendyol.writeUrl',
        category: 'extension',
        description: 'Trendyol yazma linki',
        value: this.normalizeUrlInput(this.el.trendyolWriteUrl.value)
      }
    ];
  }

  async refreshFromServer() {
    this.hideMessage();

    const ok = await this.testConnection();
    if (!ok) return;

    try {
      const base = this.getServerBase();
      const response = await fetch(`${base}/api/extension/config`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      if (!data?.success) {
        throw new Error(data?.message || 'Config alınamadı');
      }
      this.applyConfigToUI(data.data);
    } catch (error) {
      this.showMessage('error', `Config alınamadı: ${error.message}`);
    }
  }

  async save() {
    this.hideMessage();

    const base = this.getServerBase();
    await this.setStorage({ serverUrl: base });

    const ok = await this.testConnection();
    if (!ok) return;

    try {
      const payload = this.collectSettingsPayload();

      const response = await fetch(`${base}/api/settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ settings: payload })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      if (!data?.success) {
        throw new Error(data?.message || 'Kaydetme başarısız');
      }

      await this.refreshFromServer();
      this.showMessage('success', 'Ayarlar kaydedildi');

      try {
        chrome.runtime.sendMessage({ type: 'CONFIG_UPDATED' });
      } catch {}

    } catch (error) {
      this.showMessage('error', `Kaydedilemedi: ${error.message}`);
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new GokoposExtensionSettings();
});
