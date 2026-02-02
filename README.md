# 🚀 Gokopos Sistemi - Profesyonel Sipariş Otomasyon Platformu

**Gokopos**, yemek sipariş platformları (YemekSepeti, Getir, Trendyol) için geliştirilmiş **otomatik sipariş yönetim sistemidir**. Restoran işletmecilerinin sipariş süreçlerini otomatikleştirerek iş yükünü azaltır ve müşteri memnuniyetini artırır.

## 🏗️ Sistem Mimarisi

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   FRONTEND      │    │    BACKEND      │    │   EXTENSION     │
│   (Dashboard)   │◄──►│   (API Server)  │◄──►│ (Chrome Plugin) │
│                 │    │                 │    │                 │
│ • Sipariş Listesi│    │ • Veritabanı    │    │ • Platform      │
│ • Ayarlar       │    │ • SMS Servisi   │    │   Entegrasyonu  │
│ • İstatistikler │    │ • Sesli Komut   │    │ • Otomatik      │
│ • Real-time     │    │ • Socket.IO     │    │   İşlemler      │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

## 🚀 Hızlı Başlangıç

### Gereksinimler
- Node.js v16+
- MongoDB v4.4+
- Chrome Browser (Extension için)

### Kurulum
```bash
# 1. Proje kurulumu
git clone <repository>
cd gokopos

# 2. Backend kurulumu
cd backend
npm install
npm start

# 3. Frontend kurulumu
cd ../frontend
npm install
npm start

# 4. Extension kurulumu
# Chrome'da chrome://extensions/ açıp extension klasörünü yükle
```

## 📁 Proje Yapısı

```
gokopos/
├── frontend/          # React Dashboard (Port: 3000)
├── backend/           # Node.js API Server (Port: 5000)
├── extension/         # Chrome Extension
├── scripts/           # Kurulum ve deployment scriptleri
├── docs/             # Dokümantasyon
└── README.md
```

## 🎯 Özellikler

- 📊 **Tek Dashboard**: Tüm platformlardan gelen siparişleri tek yerden yönetme
- 🔄 **Real-time Güncellemeler**: Yeni siparişler anında görünür
- 📱 **Otomatik SMS**: Sipariş hazır olduğunda müşteriye bildirim
- 🎤 **Sesli Komut**: Eller meşgulken sipariş yönetimi
- 🖨️ **Yazıcı Entegrasyonu**: Otomatik fiş yazdırma
- 🔌 **Platform Entegrasyonu**: Extension ile otomatik işlem

## 📞 Destek

Detaylı kullanım rehberi ve sorun giderme için `docs/` klasörüne bakın.

---
**Gokopos** - Restoran işletmeciliğini kolaylaştıran akıllı otomasyon sistemi 🚀
