const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  orderId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  platform: {
    type: String,
    required: true,
    enum: ['yemeksepeti', 'getir', 'trendyol'],
    index: true
  },
  customer: {
    name: {
      type: String,
      required: true
    },
    phone: {
      type: String,
      required: true
    },
    address: {
      type: String,
      required: true
    }
  },
  restaurant: {
    name: {
      type: String,
      required: true
    },
    phone: {
      type: String
    },
    address: {
      type: String
    }
  },
  items: [{
    name: {
      type: String,
      required: true
    },
    quantity: {
      type: Number,
      required: true,
      min: 1
    },
    price: {
      type: Number,
      required: true,
      min: 0
    },
    notes: {
      type: String
    }
  }],
  total: {
    type: Number,
    required: true,
    min: 0
  },
  status: {
    type: String,
    required: true,
    enum: ['pending', 'preparing', 'ready', 'picked_up', 'delivered', 'cancelled'],
    default: 'pending',
    index: true
  },
  orderTime: {
    type: Date,
    required: true,
    default: Date.now,
    index: true
  },
  estimatedTime: {
    type: Number, // minutes
    default: 30
  },
  readyTime: {
    type: Date
  },
  pickedUpTime: {
    type: Date
  },
  deliveredTime: {
    type: Date
  },
  notes: {
    type: String
  },
  paymentMethod: {
    type: String,
    enum: ['cash', 'credit_card', 'digital_wallet'],
    default: 'cash'
  },
  deliveryType: {
    type: String,
    enum: ['delivery', 'pickup'],
    default: 'delivery'
  },
  courierInfo: {
    name: String,
    phone: String,
    vehicle: String
  },
  platformData: {
    // Platform-specific data
    rawOrderData: mongoose.Schema.Types.Mixed,
    platformOrderId: String,
    trackingUrl: String
  },
  notifications: {
    smsSent: {
      type: Boolean,
      default: false
    },
    smsSentAt: Date,
    emailSent: {
      type: Boolean,
      default: false
    },
    emailSentAt: Date
  },
  processing: {
    extensionProcessed: {
      type: Boolean,
      default: false
    },
    lastSyncAt: Date,
    syncAttempts: {
      type: Number,
      default: 0
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for preparation time
orderSchema.virtual('preparationTime').get(function() {
  if (this.readyTime && this.orderTime) {
    return Math.round((this.readyTime - this.orderTime) / 1000 / 60); // minutes
  }
  return null;
});

// Virtual for delivery time
orderSchema.virtual('deliveryTime').get(function() {
  if (this.deliveredTime && this.orderTime) {
    return Math.round((this.deliveredTime - this.orderTime) / 1000 / 60); // minutes
  }
  return null;
});

// Virtual for courier pickup time
orderSchema.virtual('pickupTime').get(function() {
  if (this.pickedUpTime && this.orderTime) {
    return Math.round((this.pickedUpTime - this.orderTime) / 1000 / 60); // minutes
  }
  return null;
});

// Indexes for performance
orderSchema.index({ 'orderTime': -1 });
orderSchema.index({ 'status': 1, 'orderTime': -1 });
orderSchema.index({ 'platform': 1, 'status': 1 });

// Pre-save middleware
orderSchema.pre('save', function(next) {
  // Update timestamps based on status changes
  if (this.isModified('status')) {
    const now = new Date();
    
    switch (this.status) {
      case 'ready':
        if (!this.readyTime) {
          this.readyTime = now;
        }
        break;
      case 'picked_up':
        if (!this.pickedUpTime) {
          this.pickedUpTime = now;
        }
        break;
      case 'delivered':
        if (!this.deliveredTime) {
          this.deliveredTime = now;
        }
        break;
    }
  }
  
  next();
});

// Static methods
orderSchema.statics.findByPlatform = function(platform) {
  return this.find({ platform }).sort({ orderTime: -1 });
};

orderSchema.statics.findActiveOrders = function() {
  return this.find({
    status: { $in: ['pending', 'preparing', 'ready', 'picked_up'] }
  }).sort({ orderTime: -1 });
};

orderSchema.statics.getTodayStats = function() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  
  return this.aggregate([
    {
      $match: {
        orderTime: { $gte: today, $lt: tomorrow }
      }
    },
    {
      $group: {
        _id: '$platform',
        count: { $sum: 1 },
        totalRevenue: { $sum: '$total' },
        avgPreparationTime: { $avg: '$preparationTime' }
      }
    }
  ]);
};

// Instance methods
orderSchema.methods.markAsReady = function() {
  this.status = 'ready';
  this.readyTime = new Date();
  return this.save();
};

orderSchema.methods.sendNotification = async function(type = 'sms') {
  // This will be implemented in the notification service
  this.notifications[`${type}Sent`] = true;
  this.notifications[`${type}SentAt`] = new Date();
  return this.save();
};

module.exports = mongoose.model('Order', orderSchema);
