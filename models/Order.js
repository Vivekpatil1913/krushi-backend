const mongoose = require('mongoose');

const paymentDataSchema = new mongoose.Schema({
  transactionId: { type: String, default: null },
  transactionScreenshot: { type: String, default: null },
  hasScreenshot: { type: Boolean, default: false }
}, { _id: false });

const customerInfoSchema = new mongoose.Schema({
  firstName: { type: String, required: true },
  lastName: { type: String, required: true },
  email: { type: String, required: true },
  phone: { type: String, required: true },
  address: { type: String, required: true },
  city: { type: String, required: true },
  state: { type: String, required: true },
  zipCode: { type: String, required: true },
  country: { type: String, default: 'India' }
}, { _id: false });

const itemSchema = new mongoose.Schema({
  name: { type: String, required: true },
  title: { type: String },
  image: { type: String },
  price: { type: Number, required: true },
  quantity: { type: Number, required: true },
  category: { type: String }
}, { _id: false });

const pricingSchema = new mongoose.Schema({
  subtotal: { type: Number, required: true },
  shippingFee: { type: Number, default: 0 },
  tax: { type: Number, default: 0 },
  total: { type: Number, required: true }
}, { _id: false });

const orderSchema = new mongoose.Schema({
  orderId: { type: String, required: true, unique: true },
  orderDate: { type: Date, required: true },
  customerInfo: { type: customerInfoSchema, required: true },
  items: [itemSchema],
  pricing: { type: pricingSchema, required: true },
  paymentMethod: { 
    type: String, 
    enum: ['online', 'cod'], 
    required: true 
  },
  status: { 
    type: String, 
    enum: ['pending', 'delivered', 'payment_pending'], 
    default: 'pending' 
  },
  specialInstructions: { type: String, default: '' },
  paymentData: { type: paymentDataSchema, default: null },
  // NEW FIELDS FOR ADMIN CONFIRMATION
  confirmedBy: { type: String, default: null }, // Admin name who confirmed
  confirmedAt: { type: Date, default: null }, // When it was confirmed
  statusHistory: [{
    status: { type: String, required: true },
    changedBy: { type: String, required: true },
    changedAt: { type: Date, default: Date.now },
    _id: false
  }]
}, { 
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Index for better query performance
orderSchema.index({ orderDate: -1 });
orderSchema.index({ status: 1 });
orderSchema.index({ orderId: 1 });
orderSchema.index({ 'customerInfo.email': 1 });

module.exports = mongoose.model('Order', orderSchema);
