import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { 
  Settings as SettingsIcon, 
  Smartphone, 
  Printer, 
  Shield, 
  Save,
  TestTube,
  RefreshCw
} from 'lucide-react';
import { smsAPI, printerAPI, extensionAPI, settingsAPI, ordersAPI } from '../services/api';
import toast from 'react-hot-toast';

const Settings = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('sms');
  const [formData, setFormData] = useState({
    sms: {
      enabled: true,
      recipientsCsv: '',
      template: 'Siparişiniz hazırlanıyor. Sipariş No: {{orderId}}'
    },
    extension: {
      enabled: true
    },
    printer: {
      enabled: true,
      type: 'epson',
      interface: 'usb',
      name: 'TM-T88V'
    },
    extension: {
      enabled: true,
      panelUrl: '',
      yemeksepetiReadUrl: '',
      yemeksepetiWriteUrl: '',
      getirReadUrl: '',
      getirWriteUrl: '',
      trendyolReadUrl: '',
      trendyolWriteUrl: ''
    },
    panel: {
      deliveredAutoHideSeconds: 20
    },
    test: {
      smsTestNumber: ''
    }
  });

  // Fetch configurations
  const { data: smsConfig } = useQuery('smsConfig', smsAPI.getConfig);
  const { data: printerConfig } = useQuery('printerConfig', printerAPI.getConfig);
  const { data: extensionStatus } = useQuery('extensionStatus', extensionAPI.getStatus);

  const { data: settingsData } = useQuery('settingsAll', () => settingsAPI.getAll(), {
    refetchOnWindowFocus: false
  });

  const settingsByKey = useMemo(() => {
    const map = new Map();
    const list = settingsData?.data || [];
    for (const s of list) {
      if (s?.key) map.set(s.key, s);
    }
    return map;
  }, [settingsData]);

  useEffect(() => {
    if (!settingsByKey.size) return;

    const smsEnabled = settingsByKey.get('sms.enabled')?.value;
    const smsRecipients = settingsByKey.get('sms.recipients')?.value;
    const smsTemplate = settingsByKey.get('sms.template')?.value;

    const printerEnabled = settingsByKey.get('printer.enabled')?.value;
    const printerType = settingsByKey.get('printer.type')?.value;
    const printerInterface = settingsByKey.get('printer.interface')?.value;
    const printerName = settingsByKey.get('printer.name')?.value;

    const extensionEnabled = settingsByKey.get('extension.enabled')?.value;
    const extensionPanelUrl = settingsByKey.get('extension.panelUrl')?.value;

    const yemeksepetiReadUrl = settingsByKey.get('extension.yemeksepeti.readUrl')?.value;
    const yemeksepetiWriteUrl = settingsByKey.get('extension.yemeksepeti.writeUrl')?.value;
    const getirReadUrl = settingsByKey.get('extension.getir.readUrl')?.value;
    const getirWriteUrl = settingsByKey.get('extension.getir.writeUrl')?.value;
    const trendyolReadUrl = settingsByKey.get('extension.trendyol.readUrl')?.value;
    const trendyolWriteUrl = settingsByKey.get('extension.trendyol.writeUrl')?.value;

    const deliveredAutoHideSeconds = settingsByKey.get('panel.deliveredAutoHideSeconds')?.value;

    setFormData((prev) => ({
      ...prev,
      sms: {
        ...prev.sms,
        enabled: typeof smsEnabled === 'boolean' ? smsEnabled : prev.sms.enabled,
        recipientsCsv: Array.isArray(smsRecipients) ? smsRecipients.join(',') : prev.sms.recipientsCsv,
        template: typeof smsTemplate === 'string' ? smsTemplate : prev.sms.template
      },
      printer: {
        ...prev.printer,
        enabled: typeof printerEnabled === 'boolean' ? printerEnabled : prev.printer.enabled,
        type: typeof printerType === 'string' ? printerType : prev.printer.type,
        interface: typeof printerInterface === 'string' ? printerInterface : prev.printer.interface,
        name: typeof printerName === 'string' ? printerName : prev.printer.name
      },
      extension: {
        ...prev.extension,
        enabled: typeof extensionEnabled === 'boolean' ? extensionEnabled : prev.extension.enabled,
        panelUrl: typeof extensionPanelUrl === 'string' ? extensionPanelUrl : prev.extension.panelUrl,
        yemeksepetiReadUrl: typeof yemeksepetiReadUrl === 'string' ? yemeksepetiReadUrl : prev.extension.yemeksepetiReadUrl,
        yemeksepetiWriteUrl: typeof yemeksepetiWriteUrl === 'string' ? yemeksepetiWriteUrl : prev.extension.yemeksepetiWriteUrl,
        getirReadUrl: typeof getirReadUrl === 'string' ? getirReadUrl : prev.extension.getirReadUrl,
        getirWriteUrl: typeof getirWriteUrl === 'string' ? getirWriteUrl : prev.extension.getirWriteUrl,
        trendyolReadUrl: typeof trendyolReadUrl === 'string' ? trendyolReadUrl : prev.extension.trendyolReadUrl,
        trendyolWriteUrl: typeof trendyolWriteUrl === 'string' ? trendyolWriteUrl : prev.extension.trendyolWriteUrl,
      },
      panel: {
        ...prev.panel,
        deliveredAutoHideSeconds:
          typeof deliveredAutoHideSeconds === 'number' ? deliveredAutoHideSeconds : prev.panel.deliveredAutoHideSeconds
      }
    }));
  }, [settingsByKey]);

  // Mutations
  const sendTestSMS = useMutation(smsAPI.sendTest, {
    onSuccess: (data) => {
      if (data.success) {
        toast.success('Test SMS gönderildi');
      } else {
        toast.error(data.message || 'SMS gönderilemedi');
      }
    },
    onError: (error) => {
      toast.error(error.message || 'SMS gönderilemedi');
    }
  });

  const saveSettings = useMutation(settingsAPI.bulkSet, {
    onSuccess: (data) => {
      if (data.success) {
        toast.success('Ayarlar kaydedildi');
        localStorage.setItem(
          'gokopos_delivered_hide_seconds',
          String(Number(formData.panel.deliveredAutoHideSeconds || 20))
        );
        queryClient.invalidateQueries('settingsAll');
      } else {
        toast.error(data.message || 'Ayarlar kaydedilemedi');
      }
    },
    onError: (error) => {
      toast.error(error.message || 'Ayarlar kaydedilemedi');
    }
  });

  const printTest = useMutation(printerAPI.printTest, {
    onSuccess: (data) => {
      if (data.success) {
        toast.success('Test fişi yazdırıldı');
      } else {
        toast.error(data.message || 'Yazdırma başarısız');
      }
    },
    onError: (error) => {
      toast.error(error.message || 'Yazdırma başarısız');
    }
  });

  const testExtension = useMutation(extensionAPI.test, {
    onSuccess: (data) => {
      if (data.success) {
        toast.success('Extension bağlantısı başarılı');
      } else {
        toast.error('Extension bağlantısı başarısız');
      }
    },
    onError: (error) => {
      toast.error(error.message || 'Extension test başarısız');
    }
  });

  const seedOrders = useMutation((count) => ordersAPI.seedTestOrders(count), {
    onSuccess: (data) => {
      if (data.success) {
        toast.success(`Test sipariş eklendi: ${data.data?.created || ''}`);
      } else {
        toast.error(data.message || 'Test sipariş eklenemedi');
      }
    },
    onError: (error) => {
      toast.error(error.message || 'Test sipariş eklenemedi');
    }
  });

  const reconnectPrinter = useMutation(printerAPI.reconnect, {
    onSuccess: (data) => {
      if (data.success) {
        toast.success('Yazıcı yeniden bağlandı');
        queryClient.invalidateQueries('printerStatus');
      } else {
        toast.error('Yazıcı yeniden bağlanamadı');
      }
    },
    onError: (error) => {
      toast.error(error.message || 'Yazıcı yeniden bağlanamadı');
    }
  });

  const tabs = [
    { id: 'sms', label: 'SMS Ayarları', icon: Smartphone },
    { id: 'printer', label: 'Yazıcı Ayarları', icon: Printer },
    { id: 'extension', label: 'Extension', icon: Shield },
    { id: 'panel', label: 'Panel', icon: SettingsIcon },
  ];

  const handleInputChange = (tab, field, value) => {
    setFormData(prev => ({
      ...prev,
      [tab]: {
        ...prev[tab],
        [field]: value
      }
    }));
  };

  const handleSendTestSMS = () => {
    if (!formData.test.smsTestNumber) {
      toast.error('Test telefon numarası girin');
      return;
    }
    sendTestSMS.mutate(formData.test.smsTestNumber);
  };

  const handleSave = () => {
    const recipients = String(formData.sms.recipientsCsv || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);

    const payload = [
      {
        key: 'sms.enabled',
        category: 'sms',
        description: 'SMS servisi aktif mi',
        value: Boolean(formData.sms.enabled)
      },
      {
        key: 'sms.recipients',
        category: 'sms',
        description: 'SMS alıcı numaraları',
        value: recipients
      },
      {
        key: 'sms.template',
        category: 'sms',
        description: 'SMS şablonu ({{orderId}} vb.)',
        value: String(formData.sms.template || '')
      },
      {
        key: 'printer.enabled',
        category: 'printer',
        description: 'Yazıcı servisi aktif mi',
        value: Boolean(formData.printer.enabled)
      },
      {
        key: 'printer.type',
        category: 'printer',
        description: 'Yazıcı tipi',
        value: String(formData.printer.type || '')
      },
      {
        key: 'printer.interface',
        category: 'printer',
        description: 'Yazıcı arayüzü',
        value: String(formData.printer.interface || '')
      },
      {
        key: 'printer.name',
        category: 'printer',
        description: 'Yazıcı adı',
        value: String(formData.printer.name || '')
      },
      {
        key: 'extension.enabled',
        category: 'extension',
        description: 'Chrome extension aktif mi',
        value: Boolean(formData.extension.enabled)
      },
      {
        key: 'extension.panelUrl',
        category: 'extension',
        description: 'Panel URL (opsiyonel)',
        value: String(formData.extension.panelUrl || '')
      },
      {
        key: 'extension.yemeksepeti.readUrl',
        category: 'extension',
        description: 'Yemeksepeti okuma linki',
        value: String(formData.extension.yemeksepetiReadUrl || '')
      },
      {
        key: 'extension.yemeksepeti.writeUrl',
        category: 'extension',
        description: 'Yemeksepeti yazma linki',
        value: String(formData.extension.yemeksepetiWriteUrl || '')
      },
      {
        key: 'extension.getir.readUrl',
        category: 'extension',
        description: 'Getir okuma linki',
        value: String(formData.extension.getirReadUrl || '')
      },
      {
        key: 'extension.getir.writeUrl',
        category: 'extension',
        description: 'Getir yazma linki',
        value: String(formData.extension.getirWriteUrl || '')
      },
      {
        key: 'extension.trendyol.readUrl',
        category: 'extension',
        description: 'Trendyol okuma linki',
        value: String(formData.extension.trendyolReadUrl || '')
      },
      {
        key: 'extension.trendyol.writeUrl',
        category: 'extension',
        description: 'Trendyol yazma linki',
        value: String(formData.extension.trendyolWriteUrl || '')
      },
      {
        key: 'panel.deliveredAutoHideSeconds',
        category: 'general',
        description: 'Teslim edildi siparişleri UI\'dan kaç saniye sonra gizlensin',
        value: Number(formData.panel.deliveredAutoHideSeconds || 20)
      }
    ];

    saveSettings.mutate(payload);
  };

  const handlePrintTest = () => {
    printTest.mutate();
  };

  const handleTestExtension = () => {
    testExtension.mutate();
  };

  const handleReconnectPrinter = () => {
    reconnectPrinter.mutate();
  };

  const handleSeedOrders = (count) => {
    seedOrders.mutate(count);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Ayarlar</h1>
          <p className="text-gray-600 dark:text-gray-300">Sistem yapılandırmasını yönet</p>
        </div>

        <button
          onClick={handleSave}
          disabled={saveSettings.isLoading}
          className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {saveSettings.isLoading ? (
            <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Save className="w-4 h-4 mr-2" />
          )}
          Kaydet
        </button>
      </div>

      {/* Tabs */}
      <div className="bg-white dark:bg-gray-900 rounded-lg shadow border border-gray-200 dark:border-gray-800">
        <div className="border-b border-gray-200 dark:border-gray-800">
          <nav className="flex -mb-px">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`
                    flex items-center px-6 py-3 border-b-2 font-medium text-sm transition-colors duration-200
                    ${activeTab === tab.id
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 dark:text-gray-300 hover:text-gray-700 dark:hover:text-white hover:border-gray-300'
                    }
                  `}
                >
                  <Icon className="w-4 h-4 mr-2" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-6">
          {/* SMS Settings */}
          {activeTab === 'sms' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">SMS Yapılandırması</h2>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="form-label">Twilio Hesap SID</label>
                    <input
                      type="text"
                      value={smsConfig?.data?.accountSid || ''}
                      readOnly
                      className="form-input bg-gray-50"
                      placeholder="AC1234567890abcdef"
                    />
                  </div>
                  
                  <div>
                    <label className="form-label">Gönderen Numara</label>
                    <input
                      type="text"
                      value={smsConfig?.data?.fromNumber || ''}
                      readOnly
                      className="form-input bg-gray-50"
                      placeholder="+1234567890"
                    />
                  </div>
                  
                  <div>
                    <label className="form-label">Alıcı Numaralar</label>
                    <textarea
                      rows={4}
                      value={formData.sms.recipientsCsv}
                      onChange={(e) => handleInputChange('sms', 'recipientsCsv', e.target.value)}
                      className="form-input"
                      placeholder="+905..., +905..."
                    />
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Virgülle ayırarak birden fazla numara ekleyebilirsin.</p>
                  </div>
                  
                  <div>
                    <label className="form-label">SMS Servisi</label>
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.sms.enabled)}
                        onChange={(e) => handleInputChange('sms', 'enabled', e.target.checked)}
                      />
                      <span className="text-sm font-medium text-gray-900 dark:text-white">
                        {formData.sms.enabled ? 'Aktif' : 'Pasif'}
                      </span>
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label className="form-label">SMS Şablonu</label>
                    <textarea
                      rows={4}
                      value={formData.sms.template}
                      onChange={(e) => handleInputChange('sms', 'template', e.target.value)}
                      className="form-input"
                      placeholder="Siparişiniz hazırlanıyor. Sipariş No: {{orderId}}"
                    />
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Şablonda {'{{orderId}}'} gibi alanlar kullanabilirsin.</p>
                  </div>
                </div>
              </div>

              <div className="border-t pt-6">
                <h3 className="text-md font-medium text-gray-900 mb-4">SMS Test</h3>
                
                <div className="flex items-end space-x-4">
                  <div className="flex-1">
                    <label className="form-label">Test Numarası</label>
                    <input
                      type="tel"
                      value={formData.test.smsTestNumber}
                      onChange={(e) => handleInputChange('test', 'smsTestNumber', e.target.value)}
                      className="form-input"
                      placeholder="+905441551260"
                    />
                  </div>
                  
                  <button
                    onClick={handleSendTestSMS}
                    disabled={sendTestSMS.isLoading}
                    className="btn-primary"
                  >
                    {sendTestSMS.isLoading ? (
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <TestTube className="w-4 h-4 mr-2" />
                    )}
                    Test SMS Gönder
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Printer Settings */}
          {activeTab === 'printer' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">Yazıcı Yapılandırması</h2>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="form-label">Yazıcı Servisi</label>
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.printer.enabled)}
                        onChange={(e) => handleInputChange('printer', 'enabled', e.target.checked)}
                      />
                      <span className="text-sm font-medium text-gray-900 dark:text-white">
                        {formData.printer.enabled ? 'Aktif' : 'Pasif'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="form-label">Yazıcı Tipi</label>
                    <select
                      value={formData.printer.type}
                      onChange={(e) => handleInputChange('printer', 'type', e.target.value)}
                      className="form-input"
                    >
                      <option value="epson">Epson</option>
                      <option value="star">Star</option>
                      <option value="custom">Özel</option>
                    </select>
                  </div>
                  
                  <div>
                    <label className="form-label">Bağlantı Türü</label>
                    <select
                      value={formData.printer.interface}
                      onChange={(e) => handleInputChange('printer', 'interface', e.target.value)}
                      className="form-input"
                    >
                      <option value="usb">USB</option>
                      <option value="network">Network</option>
                      <option value="bluetooth">Bluetooth</option>
                    </select>
                  </div>
                  
                  <div>
                    <label className="form-label">Yazıcı Adı</label>
                    <input
                      type="text"
                      value={formData.printer.name}
                      onChange={(e) => handleInputChange('printer', 'name', e.target.value)}
                      className="form-input"
                      placeholder="TM-T88V"
                    />
                  </div>

                  {formData.printer.interface === 'network' && (
                    <>
                      <div>
                        <label className="form-label">Yazıcı IP / Host</label>
                        <input
                          type="text"
                          value={formData.printer.host}
                          onChange={(e) => handleInputChange('printer', 'host', e.target.value)}
                          className="form-input"
                          placeholder="192.168.1.50"
                        />
                      </div>

                      <div>
                        <label className="form-label">Yazıcı Port</label>
                        <input
                          type="number"
                          value={formData.printer.port}
                          onChange={(e) => handleInputChange('printer', 'port', Number(e.target.value))}
                          className="form-input"
                          placeholder="9100"
                        />
                      </div>
                    </>
                  )}
                  
                  <div>
                    <label className="form-label">Durum</label>
                    <div className="flex items-center space-x-2">
                      <div className={`w-3 h-3 rounded-full ${printerConfig?.data?.enabled ? 'bg-green-500' : 'bg-red-500'}`}></div>
                      <span className="text-sm font-medium text-gray-900 dark:text-white">
                        {printerConfig?.data?.enabled ? 'Aktif' : 'Pasif'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t pt-6">
                <h3 className="text-md font-medium text-gray-900 mb-4">Yazıcı Test</h3>
                
                <div className="flex items-center space-x-4">
                  <button
                    onClick={handlePrintTest}
                    disabled={printTest.isLoading}
                    className="btn-primary"
                  >
                    {printTest.isLoading ? (
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Printer className="w-4 h-4 mr-2" />
                    )}
                    Test Fişi Yazdır
                  </button>
                  
                  <button
                    onClick={handleReconnectPrinter}
                    disabled={reconnectPrinter.isLoading}
                    className="btn-secondary"
                  >
                    {reconnectPrinter.isLoading ? (
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4 mr-2" />
                    )}
                    Yeniden Bağlan
                  </button>
                </div>
              </div>

              <div className="border-t pt-6">
                <h3 className="text-md font-medium text-gray-900 mb-4">Fiş Şablonu</h3>

                <div className="space-y-2">
                  <div className="text-xs text-gray-500 dark:text-gray-400">
                    Kullanılabilir değişkenler:
                    {' '}{{orderId}}, {{platform}}, {{total}}, {{customerName}}, {{customerPhone}}, {{customerAddress}}, {{restaurantName}}, {{items}}
                  </div>

                  <textarea
                    rows={8}
                    value={formData.printer.template}
                    onChange={(e) => handleInputChange('printer', 'template', e.target.value)}
                    className="form-input"
                    placeholder="GOKOPOS\nSipariş: {{orderId}}\nMüşteri: {{customerName}}\nAdres: {{customerAddress}}\n\nÜrünler:\n{{items}}\n\nToplam: {{total}} TL"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Panel */}
          {activeTab === 'panel' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">Panel Ayarları</h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="form-label">Teslim edilen siparişleri gizleme süresi (sn)</label>
                    <input
                      type="number"
                      min={0}
                      value={formData.panel.deliveredAutoHideSeconds}
                      onChange={(e) => handleInputChange('panel', 'deliveredAutoHideSeconds', Number(e.target.value))}
                      className="form-input"
                      placeholder="20"
                    />
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">DB’de kalır, sadece arayüzden gizlenir.</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Extension */}
          {activeTab === 'extension' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-medium text-white mb-4">Chrome Extension</h2>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="form-label">Durum</label>
                    <div className="flex items-center space-x-2">
                      <div className={`w-3 h-3 rounded-full ${extensionStatus?.data?.connected ? 'bg-green-500' : 'bg-red-500'}`}></div>
                      <span className="text-sm font-medium text-slate-200">
                        {extensionStatus?.data?.connected ? 'Bağlı' : 'Bağlı Değil'}
                      </span>
                    </div>
                  </div>
                  
                  <div>
                    <label className="form-label">Platform</label>
                    <div className="text-sm text-slate-300">
                      {extensionStatus?.data?.platform || 'Bilinmiyor'}
                    </div>
                  </div>
                  
                  <div>
                    <label className="form-label">Son Ping</label>
                    <div className="text-sm text-slate-300">
                      {extensionStatus?.data?.lastPing 
                        ? new Date(extensionStatus.data.lastPing).toLocaleString('tr-TR')
                        : 'Hiç ping alınmadı'
                      }
                    </div>
                  </div>
                  
                  <div>
                    <label className="form-label">Bekleyen Komutlar</label>
                    <div className="text-sm text-slate-300">
                      {extensionStatus?.data?.queueLength || 0}
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t pt-6">
                <h3 className="text-md font-medium text-white mb-4">Test & Demo</h3>
                
                <div className="space-y-3">
                  <button
                    onClick={handleTestExtension}
                    disabled={testExtension.isLoading}
                    className="btn-secondary"
                  >
                    <TestTube className="w-4 h-4 mr-2" />
                    {testExtension.isLoading ? 'Test ediliyor...' : 'Extension Bağlantısını Test Et'}
                  </button>

                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <div className="text-sm font-medium text-white">Test Siparişi Ekle</div>
                    <div className="text-xs text-slate-400 mt-1">Geliştirme ortamında dashboard’u test etmek için örnek sipariş üretir.</div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button onClick={() => handleSeedOrders(5)} disabled={seedOrders.isLoading} className="btn-secondary">+5</button>
                      <button onClick={() => handleSeedOrders(10)} disabled={seedOrders.isLoading} className="btn-secondary">+10</button>
                      <button onClick={() => handleSeedOrders(25)} disabled={seedOrders.isLoading} className="btn-secondary">+25</button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t pt-6">
                <h3 className="text-md font-medium text-white mb-4">Link Ayarları</h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="form-label">Extension Aktif</label>
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.extension.enabled)}
                        onChange={(e) => handleInputChange('extension', 'enabled', e.target.checked)}
                      />
                      <span className="text-sm font-medium text-gray-900 dark:text-white">
                        {formData.extension.enabled ? 'Aktif' : 'Pasif'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="form-label">Panel URL (opsiyonel)</label>
                    <input
                      type="text"
                      value={formData.extension.panelUrl}
                      onChange={(e) => handleInputChange('extension', 'panelUrl', e.target.value)}
                      className="form-input"
                      placeholder="https://panel.domain.com"
                    />
                  </div>

                  <div>
                    <label className="form-label">Yemeksepeti Okuma Linki</label>
                    <input
                      type="text"
                      value={formData.extension.yemeksepetiReadUrl}
                      onChange={(e) => handleInputChange('extension', 'yemeksepetiReadUrl', e.target.value)}
                      className="form-input"
                      placeholder="https://www.yemeksepeti.com/..."
                    />
                  </div>

                  <div>
                    <label className="form-label">Yemeksepeti Yazma Linki</label>
                    <input
                      type="text"
                      value={formData.extension.yemeksepetiWriteUrl}
                      onChange={(e) => handleInputChange('extension', 'yemeksepetiWriteUrl', e.target.value)}
                      className="form-input"
                      placeholder="https://www.yemeksepeti.com/..."
                    />
                  </div>

                  <div>
                    <label className="form-label">Getir Okuma Linki</label>
                    <input
                      type="text"
                      value={formData.extension.getirReadUrl}
                      onChange={(e) => handleInputChange('extension', 'getirReadUrl', e.target.value)}
                      className="form-input"
                      placeholder="https://getir.com/..."
                    />
                  </div>

                  <div>
                    <label className="form-label">Getir Yazma Linki</label>
                    <input
                      type="text"
                      value={formData.extension.getirWriteUrl}
                      onChange={(e) => handleInputChange('extension', 'getirWriteUrl', e.target.value)}
                      className="form-input"
                      placeholder="https://getir.com/..."
                    />
                  </div>

                  <div>
                    <label className="form-label">Trendyol Okuma Linki</label>
                    <input
                      type="text"
                      value={formData.extension.trendyolReadUrl}
                      onChange={(e) => handleInputChange('extension', 'trendyolReadUrl', e.target.value)}
                      className="form-input"
                      placeholder="https://www.trendyol.com/..."
                    />
                  </div>

                  <div>
                    <label className="form-label">Trendyol Yazma Linki</label>
                    <input
                      type="text"
                      value={formData.extension.trendyolWriteUrl}
                      onChange={(e) => handleInputChange('extension', 'trendyolWriteUrl', e.target.value)}
                      className="form-input"
                      placeholder="https://www.trendyol.com/..."
                    />
                  </div>
                </div>
              </div>

              <div className="border-t pt-6">
                <h3 className="text-md font-medium text-gray-900 mb-4">Extension Test</h3>
                
                <div className="flex items-center space-x-4">
                  <button
                    onClick={handleTestExtension}
                    disabled={testExtension.isLoading}
                    className="btn-primary"
                  >
                    {testExtension.isLoading ? (
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <TestTube className="w-4 h-4 mr-2" />
                    )}
                    Bağlantı Testi
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Save Button */}
          <div className="border-t pt-6">
            <div className="flex justify-end">
              <button
                onClick={() => toast.success('Ayarlar kaydedildi')}
                className="btn-primary"
              >
                <Save className="w-4 h-4 mr-2" />
                Değişiklikleri Kaydet
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;
