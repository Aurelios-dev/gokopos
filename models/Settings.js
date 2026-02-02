const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    unique: true
  },
  value: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  },
  description: {
    type: String
  },
  category: {
    type: String,
    enum: ['platform', 'sms', 'printer', 'voice', 'general', 'extension'],
    required: true
  }
}, {
  timestamps: true
});

// Static method to get setting value
settingsSchema.statics.getValue = async function(key, defaultValue = null) {
  const setting = await this.findOne({ key });
  return setting ? setting.value : defaultValue;
};

// Static method to set setting value
settingsSchema.statics.setValue = async function(key, value, description = '', category = 'general') {
  await this.findOneAndUpdate(
    { key },
    { 
      value, 
      description, 
      category,
      updatedAt: new Date()
    },
    { upsert: true, new: true }
  );
};

// Static method to get all settings by category
settingsSchema.statics.getByCategory = async function(category) {
  return this.find({ category }).sort({ key: 1 });
};

module.exports = mongoose.model('Settings', settingsSchema);
