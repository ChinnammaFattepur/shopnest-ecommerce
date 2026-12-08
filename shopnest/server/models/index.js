import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const addressSchema = new Schema({
  type: { type: String, default: 'Home', trim: true },
  fullName: { type: String, required: true, trim: true },
  mobile: { type: String, required: true, trim: true },
  house: { type: String, required: true, trim: true },
  area: { type: String, default: '', trim: true },
  city: { type: String, required: true, trim: true },
  state: { type: String, required: true, trim: true },
  pincode: { type: String, required: true, trim: true },
  isDefault: { type: Boolean, default: false }
});

const userSchema = new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  phone: { type: String, trim: true },
  gender: { type: String, trim: true },
  dateOfBirth: Date,
  avatar: String,
  isActive: { type: Boolean, default: true },
  addresses: [addressSchema],
  resetToken: { type: String, select: false },
  resetTokenExpiry: { type: Date, select: false }
}, { timestamps: true });

const productSchema = new Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, index: true },
  category: { type: Schema.Types.ObjectId, ref: 'Category' },
  subcategory: { type: String, trim: true, default: '' },
  description: String,
  price: { type: Number, required: true, min: 0 },
  oldPrice: { type: Number, min: 0 },
  images: [String],
  stock: { type: Number, default: 0, min: 0 },
  rating: { type: Number, default: 0, min: 0, max: 5 },
  reviewCount: { type: Number, default: 0, min: 0 },
  colors: [String],
  sizes: [String],
  featured: { type: Boolean, default: false },
  bestSeller: { type: Boolean, default: false },
  isNew: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true }
}, { timestamps: true, suppressReservedKeysWarning: true });

const categorySchema = new Schema({
  name: { type: String, required: true, unique: true, trim: true },
  description: String,
  image: String,
  isActive: { type: Boolean, default: true }
}, { timestamps: true, suppressReservedKeysWarning: true });

const calendarEventSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  startTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  endTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  category: { type: String, required: true, enum: ['Sales & Offers', 'Inventory', 'Product Launch', 'Campaign', 'Orders', 'General'] },
  description: { type: String, default: '', maxlength: 2000 }
}, { timestamps: true, suppressReservedKeysWarning: true });
calendarEventSchema.index({ date: 1, startTime: 1 });

const returnHistorySchema = new Schema({
  status: { type: String, required: true },
  changedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  note: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now }
}, { _id: false });

const returnRequestSchema = new Schema({
  returnId: { type: String, required: true, unique: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  order: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
  orderItemId: { type: String, required: true },
  orderId: { type: String, required: true },
  customerName: { type: String, required: true },
  customerEmail: { type: String, default: '' },
  customerPhone: { type: String, default: '' },
  product: { type: Schema.Types.ObjectId, ref: 'Product' },
  productName: { type: String, required: true },
  productImage: { type: String, default: '' },
  quantity: { type: Number, required: true, min: 1 },
  unitPrice: { type: Number, required: true, min: 0 },
  orderAmount: { type: Number, required: true, min: 0 },
  refundAmount: { type: Number, required: true, min: 0 },
  paymentMethod: { type: String, required: true },
  reason: { type: String, required: true, enum: ['Damaged product', 'Not as described', 'Size not suitable', 'Defective item', 'Wrong item received', 'Changed mind', 'Other'] },
  comments: { type: String, default: '', maxlength: 2000 },
  images: { type: [String], default: [] },
  status: { type: String, required: true, enum: ['Pending', 'Approved', 'Rejected', 'Return Received', 'Refund Processing', 'Refunded'], default: 'Pending' },
  rejectionReason: { type: String, default: '' },
  adminNotes: { type: String, default: '' },
  refundStatus: { type: String, enum: ['Not Started', 'Processing', 'Refunded'], default: 'Not Started' },
  refundMethod: { type: String, enum: ['UPI', 'Bank Transfer', 'Cash', 'Original Payment Method', 'Other'] },
  refundReferenceId: { type: String, default: '' },
  refundDate: Date,
  refundVerifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  history: { type: [returnHistorySchema], default: [] }
}, { timestamps: true, suppressReservedKeysWarning: true });
returnRequestSchema.index({ order: 1, orderItemId: 1 }, { unique: true });
returnRequestSchema.index({ user: 1, createdAt: -1 });
returnRequestSchema.index({ status: 1, createdAt: -1 });

const orderSchema = new Schema({
  orderId: { type: String, unique: true, sparse: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  items: [{
    product: { type: Schema.Types.ObjectId, ref: 'Product' },
    name: String,
    image: String,
    price: Number,
    quantity: Number
  }],
  shippingAddress: {
    name: { type: String, required: true },
    email: String,
    phone: { type: String, required: true },
    address: { type: String, required: true },
    address2: String,
    city: { type: String, required: true },
    state: { type: String, required: true },
    country: { type: String, default: 'India' },
    pincode: { type: String, required: true }
  },
  paymentMethod: { type: String, required: true },
  paymentStatus: { type: String, default: 'Pending' },
  status: { type: String, default: 'Processing' },
  trackingNumber: String,
  couponCode: String,
  idempotencyKey: { type: String, unique: true, sparse: true },
  confirmationEmailAttemptedAt: Date,
  confirmationEmailSentAt: Date,
  confirmationEmailMessageId: String,
  whatsappOptIn: { type: Boolean, default: false },
  whatsappNotifications: [{
    type: { type: String, enum: ['order_confirmation', 'order_status', 'admin_new_order'], required: true },
    statusValue: String,
    status: { type: String, enum: ['pending', 'sent', 'delivered', 'read', 'failed', 'withdrawn'], default: 'pending' },
    recipient: String,
    messageId: String,
    error: String,
    attempts: { type: Number, default: 0 },
    lastAttemptAt: Date,
    sentAt: Date,
    updatedAt: Date
  }],
  subtotal: { type: Number, required: true },
  discount: { type: Number, default: 0 },
  delivery: { type: Number, default: 0 },
  tax: { type: Number, default: 0 },
  total: { type: Number, required: true }
}, { timestamps: true });

const contactSchema = new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, trim: true },
  subject: { type: String, required: true, trim: true },
  message: { type: String, required: true, trim: true }
}, { timestamps: true });

const settingSchema = new Schema({
  storeName: { type: String, default: 'ShopNest' },
  contactEmail: { type: String, default: 'support@shopnest.com' },
  contactNumber: { type: String, default: '+91 98765 43210' },
  businessAddress: { type: String, default: 'Kalaburagi, Karnataka – 585102' }
}, { timestamps: true });

const newsletterSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true }
}, { timestamps: true });

export const User = model('User', userSchema);
const loginOtpSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  otpHash: { type: String, required: true },
  attempts: { type: Number, default: 0, min: 0, max: 5 },
  lastSentAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true, expires: 0 }
}, { timestamps: true });
export const LoginOtp = model('LoginOtp', loginOtpSchema);
export const Product = model('Product', productSchema);
export const Category = model('Category', categorySchema);
export const CalendarEvent = model('CalendarEvent', calendarEventSchema);
export const ReturnRequest = model('ReturnRequest', returnRequestSchema);
export const Order = model('Order', orderSchema);
export const Contact = model('Contact', contactSchema);
export const Setting = model('Setting', settingSchema);
export const Newsletter = model('Newsletter', newsletterSchema);
export const Cart = model('Cart', new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', unique: true },
  items: [{
    product: { type: Schema.Types.ObjectId, ref: 'Product' },
    quantity: { type: Number, default: 1, min: 1 }
  }]
}, { timestamps: true }));
export const Wishlist = model('Wishlist', new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', unique: true },
  products: [{ type: Schema.Types.ObjectId, ref: 'Product' }]
}, { timestamps: true }));
