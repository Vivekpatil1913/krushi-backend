const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  phone: { type: String, required: true },
  message: { type: String, required: true },
  category: { 
    type: String, 
    enum: ['contact us', 'write us', 'write to us'], // added "write to us" for flexibility
    required: true 
  },
  date: { type: Date, default: Date.now },
  status: { type: String, enum: ['unread', 'read'], default: 'unread' },
  starred: { type: Boolean, default: false }
});

module.exports = mongoose.model('Message', messageSchema);
