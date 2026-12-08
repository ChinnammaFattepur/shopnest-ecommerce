import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { waitUntil } from '@vercel/functions';
import { User, LoginOtp, Product, Category, CalendarEvent, ReturnRequest, Order, Contact, Cart, Wishlist, Setting, Newsletter } from '../models/index.js';
import { protect, adminOnly, userOnly, storefrontUser } from '../middleware/auth.js';
import { isEmailConfigured, sendLoginOtpEmail, sendOrderConfirmationEmail, sendReturnStatusEmail } from '../utils/emailService.js';
import { normalizeWhatsAppNumber, orderWhatsAppParameters, sendWhatsAppTemplate } from '../utils/whatsappService.js';

const r = Router();

function scheduleWhatsAppTask(task) {
  if (process.env.VERCEL) {
    const taskPromise = Promise.resolve()
      .then(task)
      .catch(error => {
        console.error('WhatsApp background task failed:', error);
      });
    waitUntil(taskPromise);
  } else {
    setImmediate(() => {
      void Promise.resolve()
        .then(task)
        .catch(error => {
          console.error('WhatsApp background task failed:', error);
        });
    });
  }
}

r.get('/webhooks/whatsapp', (req, res) => {
  const valid = req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] && req.query['hub.verify_token'] === process.env.WHATSAPP_VERIFY_TOKEN;
  if (!valid) return res.sendStatus(403);
  res.status(200).send(req.query['hub.challenge']);
});

r.post('/webhooks/whatsapp', async (req, res) => {
  const secret = process.env.WHATSAPP_APP_SECRET;
  const signature = String(req.get('x-hub-signature-256') || '');
  if (!secret || !/^sha256=[a-f0-9]{64}$/i.test(signature) || !req.rawBody) return res.sendStatus(401);
  const expected = `sha256=${crypto.createHmac('sha256', secret).update(req.rawBody).digest('hex')}`;
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(actualBuffer, expectedBuffer)) return res.sendStatus(401);
  try {
    const statuses = (req.body?.entry || []).flatMap(entry => entry.changes || []).flatMap(change => change.value?.statuses || []);
    const allowed = new Set(['sent', 'delivered', 'read', 'failed']);
    for (const status of statuses) {
      if (!status.id || !allowed.has(status.status)) continue;
      const update = { 'whatsappNotifications.$.status': status.status, 'whatsappNotifications.$.updatedAt': new Date(Number(status.timestamp || 0) * 1000 || Date.now()) };
      if (status.status === 'failed') update['whatsappNotifications.$.error'] = String(status.errors?.[0]?.message || 'WhatsApp message delivery failed').slice(0, 500);
      await Order.updateOne({ 'whatsappNotifications.messageId': status.id }, { $set: update });
    }
    res.sendStatus(200);
  } catch (error) { console.error('WhatsApp webhook processing failed:', error); res.sendStatus(500); }
});

const whatsappTemplateFor = type => process.env[`WHATSAPP_TEMPLATE_${type.toUpperCase()}`] || '';
const deliverWhatsAppNotification = async (orderId, notificationId, type, to, parameters) => {
  let sent;
  let deliveryError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      if (type !== 'admin_new_order') {
        const consent = await Order.exists({ _id: orderId, whatsappOptIn: true });
        if (!consent) {
          await Order.updateOne({ _id: orderId, 'whatsappNotifications._id': notificationId }, { $set: { 'whatsappNotifications.$.status': 'withdrawn', 'whatsappNotifications.$.error': 'Customer withdrew WhatsApp consent', 'whatsappNotifications.$.updatedAt': new Date() } });
          return;
        }
      }
      await Order.updateOne({ _id: orderId, 'whatsappNotifications._id': notificationId }, { $set: { 'whatsappNotifications.$.lastAttemptAt': new Date() }, $inc: { 'whatsappNotifications.$.attempts': 1 } });
      sent = await sendWhatsAppTemplate({ to, template: whatsappTemplateFor(type), parameters });
      break;
    } catch (error) {
      deliveryError = error;
      try { await Order.updateOne({ _id: orderId, 'whatsappNotifications._id': notificationId }, { $set: { 'whatsappNotifications.$.lastAttemptAt': new Date() } }); }
      catch (trackingError) { console.error('Could not update WhatsApp attempt count:', trackingError); }
      const permanent = (error.status && error.status < 500 && error.status !== 429) || /not configured|invalid WhatsApp phone|approved WhatsApp message template/i.test(error.message || '');
      if (permanent || attempt === 3) break;
      await new Promise(resolve => setTimeout(resolve, attempt * 1000));
    }
  }
  if (sent) {
    await Order.updateOne({ _id: orderId, 'whatsappNotifications._id': notificationId }, { $set: {
      'whatsappNotifications.$.status': 'sent', 'whatsappNotifications.$.recipient': sent.recipient,
      'whatsappNotifications.$.messageId': sent.messageId, 'whatsappNotifications.$.sentAt': new Date(),
      'whatsappNotifications.$.updatedAt': new Date(), 'whatsappNotifications.$.error': ''
    } });
  } else {
    try {
    await Order.updateOne({ _id: orderId, 'whatsappNotifications._id': notificationId }, { $set: {
      'whatsappNotifications.$.status': 'failed', 'whatsappNotifications.$.error': String(deliveryError?.message || deliveryError || 'WhatsApp delivery failed').slice(0, 500),
      'whatsappNotifications.$.updatedAt': new Date()
    } });
    } catch (error) { console.error('Could not update WhatsApp notification status:', error); }
  }
};
const queueWhatsAppNotification = async (order, type, to, parameters) => {
  try {
    const statusValue = type === 'admin_new_order' ? '' : String(parameters[5] || '');
    const existing = order.whatsappNotifications.find(item => item.type === type && item.statusValue === statusValue);
    if (existing) return existing;
    const notification = { type, statusValue, status: 'pending', recipient: normalizeWhatsAppNumber(to) || String(to || ''), attempts: 0, lastAttemptAt: new Date() };
    order.whatsappNotifications.push(notification);
    await order.save();
    const id = notification._id;
    scheduleWhatsAppTask(() => deliverWhatsAppNotification(order._id, id, type, to, parameters));
    return notification;
  } catch (error) {
    console.error('Could not queue WhatsApp notification:', error);
    return null;
  }
};

const createToken = (u) => jwt.sign({ id: u._id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
const otpLifetimeMs = 5 * 60 * 1000;
const otpCooldownMs = 60 * 1000;
const otpGenericMessage = 'If this email belongs to an active customer account, a login code will be sent.';
const hashLoginOtp = (userId, otp) => crypto.createHmac('sha256', process.env.JWT_SECRET).update(`${userId}:${otp}`).digest('hex');
const calendarEventCategories = ['Sales & Offers', 'Inventory', 'Product Launch', 'Campaign', 'Orders', 'General'];
const returnReasons = ['Damaged product', 'Not as described', 'Size not suitable', 'Defective item', 'Wrong item received', 'Changed mind', 'Other'];
const returnStatuses = ['Pending', 'Approved', 'Rejected', 'Return Received', 'Refund Processing', 'Refunded'];
const refundMethods = ['UPI', 'Bank Transfer', 'Cash', 'Original Payment Method', 'Other'];
const getReturnWindowDays = () => {
  const configured = Number.parseInt(process.env.RETURN_WINDOW_DAYS || '7', 10);
  return Number.isInteger(configured) && configured >= 0 ? Math.min(configured, 365) : 7;
};
const isWithinReturnWindow = order => {
  const deliveredAt = new Date(order.updatedAt || order.createdAt).getTime();
  const elapsed = Date.now() - deliveredAt;
  return order.status === 'Delivered' && elapsed >= 0 && elapsed <= getReturnWindowDays() * 24 * 60 * 60 * 1000;
};

function normalizeCalendarEvent(body = {}) {
  const title = String(body.title || '').trim();
  const date = String(body.date || '').trim();
  const startTime = String(body.startTime || '').trim();
  const endTime = String(body.endTime || '').trim();
  const category = String(body.category || '').trim();
  const description = String(body.description || '').trim();
  const dateValue = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00.000Z`) : null;
  if (!title) return { error: 'Event title is required.' };
  if (title.length > 120) return { error: 'Event title must be 120 characters or fewer.' };
  if (!dateValue || Number.isNaN(dateValue.getTime()) || dateValue.toISOString().slice(0, 10) !== date) return { error: 'Enter a valid event date.' };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime)) return { error: 'Enter a valid start and end time.' };
  if (endTime <= startTime) return { error: 'End time must be later than start time.' };
  if (!calendarEventCategories.includes(category)) return { error: 'Choose a valid event category.' };
  if (description.length > 2000) return { error: 'Description must be 2,000 characters or fewer.' };
  return { values: { title, date, startTime, endTime, category, description } };
}

async function issueLoginOtp(req, res) {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!emailRegex.test(email)) {
    return res.status(400).json({ message: 'Please enter a valid email address.' });
  }
  if (!isEmailConfigured()) {
    return res.status(503).json({ message: 'Email login is temporarily unavailable. Please try again later.' });
  }

  const customer = await User.findOne({ email, role: 'user', isActive: true });
  if (!customer) return res.status(202).json({ message: otpGenericMessage });

  const now = new Date();
  const otp = String(crypto.randomInt(100000, 1000000));
  const challengeFields = {
    otpHash: hashLoginOtp(customer._id, otp),
    attempts: 0,
    lastSentAt: now,
    expiresAt: new Date(now.getTime() + otpLifetimeMs)
  };

  let challenge;
  try {
    const existing = await LoginOtp.findOne({ user: customer._id });
    if (existing) {
      challenge = await LoginOtp.findOneAndUpdate(
        { _id: existing._id, lastSentAt: { $lte: new Date(now.getTime() - otpCooldownMs) } },
        { $set: challengeFields },
        { new: true }
      );
      if (!challenge) return res.status(202).json({ message: otpGenericMessage });
    } else {
      challenge = await LoginOtp.create({ user: customer._id, ...challengeFields });
    }
  } catch (error) {
    if (error?.code === 11000) return res.status(202).json({ message: otpGenericMessage });
    throw error;
  }

  try {
    await sendLoginOtpEmail({ customer, otp });
  } catch {
    await LoginOtp.deleteOne({ _id: challenge._id, otpHash: challengeFields.otpHash }).catch(() => {});
    return res.status(503).json({ message: 'We could not send a verification code right now. Please try again later.' });
  }

  return res.status(202).json({ message: otpGenericMessage });
}

const formatUser = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  phone: u.phone || '',
  gender: u.gender || '',
  dateOfBirth: u.dateOfBirth || null,
  avatar: u.avatar || '',
  role: u.role,
  isActive: u.isActive
});

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

const emailRegex = /^\S+@\S+\.\S+$/;
const mobileRegex = /^\d{10}$/;
const indianMobileRegex = /^(?:\+91)?[6-9]\d{9}$/;
const pincodeRegex = /^\d{6}$/;

const toSlug = (text) =>
  String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

// ============ AUTH ROUTES ============

r.post('/auth/register', async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email and password are required' });
    }
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: 'Enter a valid email address' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }
    if (await User.exists({ email })) {
      return res.status(409).json({ message: 'Email is already registered' });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const u = new User({ name, email, password: hashedPassword, role: 'user' });
    const token = createToken(u);
    await u.save();
    return res.status(201).json({ token, user: formatUser(u) });
  } catch (e) {
    if (e?.code === 11000) {
      return res.status(409).json({ message: 'Email is already registered' });
    }
    if (e?.name === 'ValidationError') {
      return res.status(400).json({ message: 'Please check the registration details and try again.' });
    }
    return res.status(500).json({ message: 'Registration could not be completed right now. Please try again.' });
  }
});

r.post('/auth/send-otp', async (req, res, next) => {
  try { await issueLoginOtp(req, res); } catch (error) { next(error); }
});

r.post('/auth/resend-otp', async (req, res, next) => {
  try { await issueLoginOtp(req, res); } catch (error) { next(error); }
});

r.post('/auth/verify-otp', async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const otp = String(req.body?.otp || '').trim();
    if (!emailRegex.test(email)) return res.status(400).json({ message: 'Please enter a valid email address.' });
    if (!/^\d{6}$/.test(otp)) return res.status(400).json({ message: 'Invalid verification code. Please try again.' });

    const customer = await User.findOne({ email, role: 'user', isActive: true });
    if (!customer) return res.status(400).json({ message: 'Invalid or expired verification code. Check the code or request a new one.' });

    const now = new Date();
    const challenge = await LoginOtp.findOne({ user: customer._id });
    if (!challenge || challenge.expiresAt <= now) {
      return res.status(400).json({ message: 'Invalid or expired verification code. Check the code or request a new one.' });
    }
    if (challenge.attempts >= 5) {
      return res.status(429).json({ message: 'Too many attempts. Please request a new code.' });
    }

    const suppliedHash = Buffer.from(hashLoginOtp(customer._id, otp), 'hex');
    const storedHash = Buffer.from(challenge.otpHash, 'hex');
    const matches = suppliedHash.length === storedHash.length && crypto.timingSafeEqual(suppliedHash, storedHash);
    if (!matches) {
      const updated = await LoginOtp.findOneAndUpdate(
        { _id: challenge._id, expiresAt: { $gt: now }, attempts: { $lt: 5 } },
        { $inc: { attempts: 1 } },
        { new: true }
      );
      if (!updated || updated.attempts >= 5) {
        return res.status(429).json({ message: 'Too many attempts. Please request a new code.' });
      }
      return res.status(400).json({ message: 'Invalid or expired verification code. Check the code or request a new one.' });
    }

    const consumed = await LoginOtp.findOneAndDelete({
      _id: challenge._id,
      user: customer._id,
      otpHash: challenge.otpHash,
      attempts: { $lt: 5 },
      expiresAt: { $gt: now }
    });
    if (!consumed) return res.status(400).json({ message: 'Invalid or expired verification code. Check the code or request a new one.' });

    return res.json({ token: createToken(customer), user: formatUser(customer) });
  } catch (error) {
    next(error);
  }
});

r.post('/auth/login', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const u = await User.findOne({ email }).select('+password');
    if (!u || !(await bcrypt.compare(password, u.password || ''))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (!['admin', 'user'].includes(u.role)) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (!u.isActive) {
      return res.status(403).json({
        message: 'Your account has been deactivated. Please contact support.'
      });
    }

    res.json({ token: createToken(u), user: formatUser(u) });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

r.get('/auth/me', protect, (req, res) => {
  res.json(formatUser(req.user));
});

r.post('/auth/forgot-password', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!email || !emailRegex.test(email)) {
      return res.status(400).json({ message: 'Please enter a valid email address' });
    }

    const u = await User.findOne({ email });
    if (u) {
      const rawToken = crypto.randomBytes(3).toString('hex').toUpperCase();
      u.resetToken = await bcrypt.hash(rawToken, 8);
      u.resetTokenExpiry = new Date(Date.now() + 15 * 60 * 1000);
      await u.save();
    }

    res.json({
      message: 'If an account exists with this email, password reset instructions have been processed.'
    });
  } catch (e) {
    res.status(500).json({ message: 'Unable to process password reset request' });
  }
});

// ============ PRODUCT ROUTES ============

r.get('/products', async (req, res, next) => {
  try {
    const { category, search, sort = 'createdAt', order = 'desc', minPrice, maxPrice, minRating, promo } = req.query;
    const q = { isActive: true };

    if (search) {
      const safeSearch = String(search).trim();
      q.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { description: { $regex: safeSearch, $options: 'i' } }
      ];
    }

    if (category && category !== 'All') {
      if (isValidObjectId(category)) {
        q.category = category;
      } else {
        const catDoc = await Category.findOne({
          name: { $regex: `^${String(category).trim()}$`, $options: 'i' },
          isActive: true
        });
        if (!catDoc) return res.json([]);
        q.category = catDoc._id;
      }
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      q.price = {};
      if (minPrice !== undefined && minPrice !== '') q.price.$gte = Number(minPrice);
      if (maxPrice !== undefined && maxPrice !== '') q.price.$lte = Number(maxPrice);
    }

    if (minRating !== undefined && minRating !== '') {
      q.rating = { $gte: Number(minRating) };
    }

    if (promo === 'offer') {
      q.$expr = { $gt: ['$oldPrice', '$price'] };
    } else if (promo === 'new') {
      q.$or = [{ isNew: true }, { featured: true }];
    }

    let sortObj = { [sort]: order === 'asc' ? 1 : -1 };
    if (sort === 'popular') sortObj = { reviewCount: -1, rating: -1 };

    const items = await Product.find(q).populate('category').sort(sortObj);
    res.json(items);
  } catch (e) {
    next(e);
  }
});

r.get('/admin/products', protect, adminOnly, async (req, res, next) => {
  try {
    const items = await Product.find().populate('category').sort({ createdAt: -1 });
    res.json(items);
  } catch (e) {
    next(e);
  }
});

r.get('/products/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const p = isValidObjectId(id)
      ? await Product.findById(id).populate('category')
      : await Product.findOne({ slug: id }).populate('category');

    if (!p) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json(p);
  } catch (e) {
    next(e);
  }
});

r.post('/products', protect, adminOnly, async (req, res) => {
  try {
    const body = { ...req.body };
    if (!body.name || body.price === undefined) {
      return res.status(400).json({ message: 'Product name and price are required' });
    }
    if (!body.slug) body.slug = toSlug(body.name);
    if (typeof body.images === 'string') {
      body.images = body.images.split(',').map((s) => s.trim()).filter(Boolean);
    }
    if (body.category && !isValidObjectId(body.category)) {
      const catDoc = await Category.findOne({ name: body.category });
      if (catDoc) body.category = catDoc._id;
    }
    const created = await Product.create(body);
    const populated = await created.populate('category');
    res.status(201).json(populated);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

r.put('/products/:id', protect, adminOnly, async (req, res) => {
  try {
    const body = { ...req.body };
    if (body.name && !body.slug) body.slug = toSlug(body.name);
    if (typeof body.images === 'string') {
      body.images = body.images.split(',').map((s) => s.trim()).filter(Boolean);
    }
    if (body.category && !isValidObjectId(body.category)) {
      const catDoc = await Category.findOne({ name: body.category });
      if (catDoc) body.category = catDoc._id;
    }
    const p = await Product.findByIdAndUpdate(req.params.id, body, { new: true, runValidators: true }).populate('category');
    if (!p) return res.status(404).json({ message: 'Product not found' });
    res.json(p);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

r.delete('/products/:id', protect, adminOnly, async (req, res) => {
  try {
    const p = await Product.findByIdAndDelete(req.params.id);
    if (!p) return res.status(404).json({ message: 'Product not found' });
    res.json({ message: 'Product deleted' });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

// ============ ADMIN CALENDAR ROUTES ============

r.get('/admin/calendar-events', protect, adminOnly, async (req, res, next) => {
  try {
    const events = await CalendarEvent.find().sort({ date: 1, startTime: 1 });
    res.json(events);
  } catch (e) {
    next(e);
  }
});

r.post('/admin/calendar-events', protect, adminOnly, async (req, res) => {
  const normalized = normalizeCalendarEvent(req.body);
  if (normalized.error) return res.status(400).json({ message: normalized.error });
  try {
    const event = await CalendarEvent.create(normalized.values);
    res.status(201).json(event);
  } catch (e) {
    res.status(400).json({ message: e.message || 'Could not create calendar event.' });
  }
});

r.put('/admin/calendar-events/:id', protect, adminOnly, async (req, res) => {
  const normalized = normalizeCalendarEvent(req.body);
  if (normalized.error) return res.status(400).json({ message: normalized.error });
  try {
    const event = await CalendarEvent.findByIdAndUpdate(req.params.id, normalized.values, { new: true, runValidators: true });
    if (!event) return res.status(404).json({ message: 'Calendar event not found.' });
    res.json(event);
  } catch (e) {
    res.status(400).json({ message: e.message || 'Could not update calendar event.' });
  }
});

r.delete('/admin/calendar-events/:id', protect, adminOnly, async (req, res) => {
  try {
    const event = await CalendarEvent.findByIdAndDelete(req.params.id);
    if (!event) return res.status(404).json({ message: 'Calendar event not found.' });
    res.json({ message: 'Calendar event deleted.' });
  } catch (e) {
    res.status(400).json({ message: e.message || 'Could not delete calendar event.' });
  }
});

// ============ CATEGORY ROUTES ============

r.get('/categories', async (req, res, next) => {
  try {
    const cats = await Category.find({ isActive: true }).sort({ name: 1 });
    const counts = await Product.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$category', count: { $sum: 1 } } }
    ]);
    const countMap = Object.fromEntries(counts.map((c) => [String(c._id), c.count]));
    res.json(cats.map((c) => ({ ...c.toObject(), productCount: countMap[String(c._id)] || 0 })));
  } catch (e) {
    next(e);
  }
});

r.get('/admin/categories', protect, adminOnly, async (req, res, next) => {
  try {
    const cats = await Category.find().sort({ name: 1 });
    const counts = await Product.aggregate([
      { $group: { _id: '$category', count: { $sum: 1 } } }
    ]);
    const countMap = Object.fromEntries(counts.map((c) => [String(c._id), c.count]));
    res.json(cats.map((c) => ({ ...c.toObject(), productCount: countMap[String(c._id)] || 0 })));
  } catch (e) {
    next(e);
  }
});

r.post('/categories', protect, adminOnly, async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ message: 'Category name is required' });
    const cat = await Category.create({
      name,
      description: req.body.description || '',
      image: req.body.image || '',
      isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true
    });
    res.status(201).json({ ...cat.toObject(), productCount: 0 });
  } catch (e) {
    res.status(400).json({ message: e.code === 11000 ? 'Category already exists' : e.message });
  }
});

r.put('/categories/:id', protect, adminOnly, async (req, res) => {
  try {
    const cat = await Category.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!cat) return res.status(404).json({ message: 'Category not found' });
    res.json(cat);
  } catch (e) {
    res.status(400).json({ message: e.code === 11000 ? 'Category already exists' : e.message });
  }
});

r.delete('/categories/:id', protect, adminOnly, async (req, res) => {
  try {
    const cat = await Category.findByIdAndDelete(req.params.id);
    if (!cat) return res.status(404).json({ message: 'Category not found' });
    res.json({ message: 'Category deleted' });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

// ============ CART ROUTES ============

const populateCart = async (cart) => {
  if (!cart) return { items: [] };
  await cart.populate({ path: 'items.product', populate: { path: 'category' } });
  cart.items = cart.items.filter((i) => i.product && i.product.isActive);
  return cart;
};

r.get('/cart', protect, storefrontUser, async (req, res, next) => {
  try {
    const c = await Cart.findOne({ user: req.user._id });
    res.json(await populateCart(c));
  } catch (e) {
    next(e);
  }
});

r.put('/cart', protect, storefrontUser, async (req, res, next) => {
  try {
    const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
    const nextItems = [];
    for (const item of rawItems) {
      const productId = item.productId || item._id || item.id;
      const qty = Math.max(1, Number(item.quantity || item.qty || 1));
      if (!isValidObjectId(productId)) continue;
      const product = await Product.findById(productId);
      if (!product || !product.isActive || product.stock <= 0) continue;
      const clamped = Math.min(qty, product.stock);
      const existing = nextItems.find((x) => String(x.product) === String(productId));
      if (existing) existing.quantity = Math.min(product.stock, existing.quantity + clamped);
      else nextItems.push({ product: productId, quantity: clamped });
    }

    const c = await Cart.findOneAndUpdate(
      { user: req.user._id },
      { $set: { items: nextItems } },
      { upsert: true, new: true }
    );
    res.json(await populateCart(c));
  } catch (e) {
    next(e);
  }
});

r.post('/cart', protect, storefrontUser, async (req, res, next) => {
  try {
    const { productId, quantity = 1 } = req.body;
    if (!isValidObjectId(productId)) {
      return res.status(400).json({ message: 'Invalid product ID' });
    }
    const product = await Product.findById(productId);
    if (!product || !product.isActive) {
      return res.status(404).json({ message: 'Product not found' });
    }
    if (product.stock <= 0) {
      return res.status(400).json({ message: 'Product is out of stock' });
    }

    let c = (await Cart.findOne({ user: req.user._id })) || new Cart({ user: req.user._id, items: [] });
    const qtyToAdd = Math.max(1, Number(quantity || 1));
    const existing = c.items.find((x) => String(x.product) === String(productId));

    if (existing) {
      existing.quantity = Math.min(product.stock, existing.quantity + qtyToAdd);
    } else {
      c.items.push({ product: productId, quantity: Math.min(product.stock, qtyToAdd) });
    }

    await c.save();
    res.json(await populateCart(c));
  } catch (e) {
    next(e);
  }
});

r.delete('/cart/:productId', protect, storefrontUser, async (req, res, next) => {
  try {
    const c = await Cart.findOne({ user: req.user._id });
    if (c) {
      c.items = c.items.filter((x) => String(x.product) !== String(req.params.productId));
      await c.save();
    }
    res.json(await populateCart(c));
  } catch (e) {
    next(e);
  }
});

r.delete('/cart', protect, storefrontUser, async (req, res, next) => {
  try {
    await Cart.findOneAndUpdate({ user: req.user._id }, { $set: { items: [] } });
    res.json({ items: [] });
  } catch (e) {
    next(e);
  }
});

// ============ WISHLIST ROUTES ============

const populateWishlist = async (w) => {
  if (!w) return { products: [] };
  await w.populate({ path: 'products', populate: { path: 'category' } });
  w.products = w.products.filter((p) => p && p.isActive);
  return w;
};

r.get('/wishlist', protect, storefrontUser, async (req, res, next) => {
  try {
    const w = await Wishlist.findOne({ user: req.user._id });
    res.json(await populateWishlist(w));
  } catch (e) {
    next(e);
  }
});

r.post('/wishlist/:productId', protect, storefrontUser, async (req, res, next) => {
  try {
    const id = req.params.productId;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid product ID' });
    }
    let w = (await Wishlist.findOne({ user: req.user._id })) || new Wishlist({ user: req.user._id, products: [] });
    const exists = w.products.some((x) => String(x) === String(id));
    w.products = exists ? w.products.filter((x) => String(x) !== String(id)) : [...w.products, id];
    await w.save();
    res.json(await populateWishlist(w));
  } catch (e) {
    next(e);
  }
});

// ============ RETURNS & REFUNDS ROUTES ============

r.get('/returns/eligible-orders', protect, userOnly, async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.user._id, status: 'Delivered' }).sort({ updatedAt: -1 });
    const previousRequests = orders.length
      ? await ReturnRequest.find({ user: req.user._id, order: { $in: orders.map(order => order._id) } }).select('order orderItemId')
      : [];
    const requestedByOrder = new Map();
    for (const request of previousRequests) {
      const orderKey = String(request.order);
      if (!requestedByOrder.has(orderKey)) requestedByOrder.set(orderKey, new Set());
      requestedByOrder.get(orderKey).add(request.orderItemId);
    }
    const eligibleOrders = [];
    for (const order of orders) {
      if (!isWithinReturnWindow(order)) continue;
      const requested = requestedByOrder.get(String(order._id)) || new Set();
      const items = order.items.filter(item => !requested.has(String(item._id))).map(item => ({
        orderItemId: String(item._id),
        product: item.product,
        name: item.name,
        image: item.image || '',
        quantity: item.quantity,
        price: item.price
      }));
      if (items.length) eligibleOrders.push({
        _id: order._id,
        orderId: order.orderId,
        updatedAt: order.updatedAt,
        returnWindowDays: getReturnWindowDays(),
        paymentMethod: order.paymentMethod,
        total: order.total,
        items
      });
    }
    res.json(eligibleOrders);
  } catch (e) {
    next(e);
  }
});

r.get('/returns/my-returns', protect, userOnly, async (req, res, next) => {
  try {
    res.json(await ReturnRequest.find({ user: req.user._id }).sort({ createdAt: -1 }));
  } catch (e) {
    next(e);
  }
});

r.post('/returns', protect, userOnly, async (req, res) => {
  try {
    const orderId = String(req.body?.orderId || '');
    const orderItemId = String(req.body?.orderItemId || '');
    const reason = String(req.body?.reason || '');
    const comments = String(req.body?.comments || '').trim();
    const quantity = Number(req.body?.quantity);
    const images = req.body?.images ?? [];
    if (!isValidObjectId(orderId)) return res.status(400).json({ message: 'Choose a valid order.' });
    if (!orderItemId || !Number.isInteger(quantity) || quantity < 1) return res.status(400).json({ message: 'Choose an order item and valid quantity.' });
    if (!returnReasons.includes(reason)) return res.status(400).json({ message: 'Choose a valid return reason.' });
    if (comments.length > 2000) return res.status(400).json({ message: 'Comments must be 2,000 characters or fewer.' });
    if (!Array.isArray(images) || images.length > 3 || images.some(image => typeof image !== 'string' || image.length > 450000 || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(image))) {
      return res.status(400).json({ message: 'Add up to 3 valid JPG, PNG, or WEBP images, each under 330 KB after compression.' });
    }

    const order = await Order.findOne({ _id: orderId, user: req.user._id });
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    if (!isWithinReturnWindow(order)) return res.status(400).json({ message: `Returns are available for delivered orders within ${getReturnWindowDays()} days.` });
    const item = order.items.find(line => String(line._id) === orderItemId);
    if (!item) return res.status(404).json({ message: 'This item is not part of the selected order.' });
    if (quantity > Number(item.quantity)) return res.status(400).json({ message: 'Return quantity cannot exceed the purchased quantity.' });
    if (await ReturnRequest.exists({ order: order._id, orderItemId })) return res.status(409).json({ message: 'A return request already exists for this order item.' });

    const lineAmount = Number(item.price) * quantity;
    const discountShare = order.subtotal ? Number(order.discount || 0) * lineAmount / Number(order.subtotal) : 0;
    const taxableSubtotal = Math.max(0, Number(order.subtotal || 0) - Number(order.discount || 0));
    const taxShare = taxableSubtotal ? Number(order.tax || 0) * Math.max(0, lineAmount - discountShare) / taxableSubtotal : 0;
    const refundAmount = Math.max(0, Math.round((lineAmount - discountShare + taxShare) * 100) / 100);
    const customerName = String(req.user.name || order.shippingAddress?.name || 'ShopNest Customer').trim();
    const returnRequest = await ReturnRequest.create({
      returnId: `RET${Date.now().toString(36).toUpperCase()}${crypto.randomInt(1000, 10000)}`,
      user: req.user._id,
      order: order._id,
      orderItemId,
      orderId: order.orderId || String(order._id),
      customerName,
      customerEmail: req.user.email || order.shippingAddress?.email || '',
      customerPhone: order.shippingAddress?.phone || req.user.phone || '',
      product: item.product,
      productName: item.name,
      productImage: item.image || '',
      quantity,
      unitPrice: item.price,
      orderAmount: order.total,
      refundAmount,
      paymentMethod: order.paymentMethod,
      reason,
      comments,
      images,
      status: 'Pending',
      history: [{ status: 'Pending', changedBy: req.user._id, note: 'Return request submitted by customer.' }]
    });
    const emailAccepted = await sendReturnStatusEmail({ returnRequest, status: 'Pending' });
    res.status(201).json({ ...returnRequest.toObject(), emailAccepted });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ message: 'A return request already exists for this order item.' });
    res.status(400).json({ message: e.message || 'Could not submit return request.' });
  }
});

r.get('/admin/returns/summary', protect, adminOnly, async (req, res, next) => {
  try {
    const [total, pending, approved, refunded] = await Promise.all([
      ReturnRequest.countDocuments(),
      ReturnRequest.countDocuments({ status: 'Pending' }),
      ReturnRequest.countDocuments({ status: 'Approved' }),
      ReturnRequest.countDocuments({ status: 'Refunded', refundStatus: 'Refunded' })
    ]);
    res.json({ total, pending, approved, refunded });
  } catch (e) {
    next(e);
  }
});

r.get('/admin/returns', protect, adminOnly, async (req, res, next) => {
  try {
    res.json(await ReturnRequest.find().sort({ createdAt: -1 }));
  } catch (e) {
    next(e);
  }
});

r.get('/admin/returns/:id', protect, adminOnly, async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid return request ID.' });
    const returnRequest = await ReturnRequest.findById(req.params.id).populate('user', 'name email').populate('order', 'orderId paymentMethod paymentStatus total status createdAt');
    if (!returnRequest) return res.status(404).json({ message: 'Return request not found.' });
    res.json(returnRequest);
  } catch (e) {
    next(e);
  }
});

r.patch('/admin/returns/:id/status', protect, adminOnly, async (req, res) => {
  const status = String(req.body?.status || '');
  const transitions = { Approved: 'Pending', Rejected: 'Pending', 'Return Received': 'Approved', 'Refund Processing': 'Return Received' };
  if (!returnStatuses.includes(status) || !transitions[status]) return res.status(400).json({ message: 'Invalid return status transition.' });
  const rejectionReason = String(req.body?.rejectionReason || '').trim();
  const adminNotes = String(req.body?.adminNotes || '').trim();
  if (status === 'Rejected' && !rejectionReason) return res.status(400).json({ message: 'A reason is required when rejecting a return.' });
  if (rejectionReason.length > 1000 || adminNotes.length > 2000) return res.status(400).json({ message: 'Notes are too long.' });
  try {
    const update = { status, adminNotes };
    if (status === 'Rejected') update.rejectionReason = rejectionReason;
    if (status === 'Refund Processing') update.refundStatus = 'Processing';
    const returnRequest = await ReturnRequest.findOneAndUpdate(
      { _id: req.params.id, status: transitions[status] },
      { $set: update, $push: { history: { status, changedBy: req.user._id, note: status === 'Rejected' ? rejectionReason : adminNotes } } },
      { new: true, runValidators: true }
    );
    if (!returnRequest) {
      const existing = await ReturnRequest.findById(req.params.id).select('status');
      return res.status(existing ? 409 : 404).json({ message: existing ? `Cannot move a ${existing.status} request to ${status}.` : 'Return request not found.' });
    }
    const emailAccepted = await sendReturnStatusEmail({ returnRequest, status });
    res.json({ ...returnRequest.toObject(), emailAccepted });
  } catch (e) {
    res.status(400).json({ message: e.message || 'Could not update return status.' });
  }
});

r.post('/admin/returns/:id/refund', protect, adminOnly, async (req, res) => {
  const refundMethod = String(req.body?.refundMethod || '');
  const refundReferenceId = String(req.body?.refundReferenceId || '').trim();
  const adminNotes = String(req.body?.adminNotes || '').trim();
  if (req.body?.verified !== true) return res.status(400).json({ message: 'Confirm that the refund was sent and independently verified.' });
  if (!refundMethods.includes(refundMethod)) return res.status(400).json({ message: 'Choose a valid refund method.' });
  if (refundReferenceId.length < 2 || refundReferenceId.length > 120) return res.status(400).json({ message: 'Enter a valid refund transaction or reference ID.' });
  if (adminNotes.length > 2000) return res.status(400).json({ message: 'Admin notes must be 2,000 characters or fewer.' });
  try {
    const existing = await ReturnRequest.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Return request not found.' });
    if (existing.status === 'Refunded' || existing.refundStatus === 'Refunded') return res.status(409).json({ message: 'This refund has already been recorded.' });
    if (existing.status !== 'Refund Processing' || existing.refundStatus !== 'Processing') return res.status(409).json({ message: 'Move the return to Refund Processing before recording a verified refund.' });

    const refundDate = new Date();
    const returnRequest = await ReturnRequest.findOneAndUpdate(
      { _id: req.params.id, status: 'Refund Processing', refundStatus: 'Processing' },
      { $set: { status: 'Refunded', refundStatus: 'Refunded', refundMethod, refundReferenceId, refundDate, refundVerifiedBy: req.user._id, adminNotes }, $push: { history: { status: 'Refunded', changedBy: req.user._id, note: `Administrator verified refund ${refundReferenceId}.` } } },
      { new: true, runValidators: true }
    );
    if (!returnRequest) return res.status(409).json({ message: 'This refund was already recorded by another administrator.' });
    const emailAccepted = await sendReturnStatusEmail({ returnRequest, status: 'Refunded' });
    res.json({ ...returnRequest.toObject(), emailAccepted });
  } catch (e) {
    res.status(400).json({ message: e.message || 'Could not record verified refund.' });
  }
});

// ============ ORDER ROUTES ============

r.post('/orders', protect, storefrontUser, async (req, res) => {
  try {
    const { items: rawItems, shippingAddress, paymentMethod, couponCode, idempotencyKey, whatsappOptIn } = req.body;

    if (idempotencyKey) {
      const existing = await Order.findOne({ user: req.user._id, idempotencyKey: String(idempotencyKey) });
      if (existing) {
        const emailSent = await sendOrderConfirmationEmail({
          order: existing,
          customer: { name: req.user.name, email: req.user.email }
        });
        if (existing.whatsappOptIn) await queueWhatsAppNotification(existing, 'order_confirmation', existing.shippingAddress.phone, orderWhatsAppParameters(existing));
        if (process.env.WHATSAPP_ADMIN_NUMBER) {
          await queueWhatsAppNotification(existing, 'admin_new_order', process.env.WHATSAPP_ADMIN_NUMBER, [
            existing.shippingAddress.name, existing.shippingAddress.phone, existing.orderId,
            existing.items.map(item => `${item.name} x ${item.quantity}`).join(', '),
            `INR ${Number(existing.total).toFixed(2)}`, existing.paymentMethod,
            new Date(existing.createdAt).toLocaleDateString('en-IN')
          ]);
        }
        return res.status(200).json({ ...existing.toObject(), emailSent });
      }
    }

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({ message: 'Your cart is empty' });
    }

    const addr = shippingAddress || {};
    const name = String(addr.name || addr.fullName || '').trim();
    const email = String(addr.email || req.user.email || '').trim().toLowerCase();
    const phone = String(addr.phone || addr.mobile || '').replace(/[\s-]/g, '').trim();
    const addressLine = String(addr.address || addr.house || '').trim();
    const address2 = String(addr.address2 || addr.area || '').trim();
    const city = String(addr.city || '').trim();
    const state = String(addr.state || '').trim();
    const country = String(addr.country || 'India').trim();
    const pincode = String(addr.pincode || '').trim();

    if (!name || !phone || !addressLine || !city || !state || !pincode) {
      return res.status(400).json({ message: 'All shipping address fields are required' });
    }
    if (!indianMobileRegex.test(phone) && !mobileRegex.test(phone)) {
      return res.status(400).json({ message: 'Enter a valid 10-digit mobile number' });
    }
    if (!pincodeRegex.test(pincode)) {
      return res.status(400).json({ message: 'Enter a valid 6-digit PIN code' });
    }

    const allowedPayments = ['Cash on Delivery', 'UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Debit / Credit Card', 'Razorpay'];
    if (!allowedPayments.includes(paymentMethod)) {
      return res.status(400).json({ message: 'Please select a valid payment method' });
    }

    const orderItems = [];
    let subtotal = 0;

    for (const item of rawItems) {
      const productId = item.product || item.productId || item._id || item.id;
      const quantity = Math.max(1, Number(item.quantity || item.qty || 1));

      if (!isValidObjectId(productId)) {
        return res.status(400).json({ message: 'Invalid product in cart' });
      }
      const product = await Product.findById(productId);
      if (!product || !product.isActive) {
        return res.status(404).json({ message: 'One or more products in your cart are unavailable' });
      }
      if (product.stock < quantity) {
        return res.status(400).json({ message: `Insufficient stock for ${product.name} (${product.stock} available)` });
      }

      orderItems.push({
        product: product._id,
        name: product.name,
        image: product.images?.[0] || '',
        price: product.price,
        quantity
      });
      subtotal += product.price * quantity;
    }

    for (const oi of orderItems) {
      await Product.findByIdAndUpdate(oi.product, { $inc: { stock: -oi.quantity } });
    }

    const cleanCoupon = String(couponCode || '').trim().toUpperCase();
    const discount = cleanCoupon === 'SHOP500' && subtotal >= 3000 ? 500 : 0;
    const delivery = subtotal - discount >= 999 ? 0 : 99;
    const tax = Math.round((subtotal - discount) * 0.18);
    const total = subtotal - discount + delivery + tax;
    const paymentStatus = paymentMethod === 'Cash on Delivery' ? 'Pending' : 'Paid';
    const orderId = `SN${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 90)}`;

    const order = await Order.create({
      orderId,
      user: req.user._id,
      items: orderItems,
      shippingAddress: { name, email, phone, address: addressLine, address2, city, state, country, pincode },
      paymentMethod,
      paymentStatus,
      status: 'Processing',
      whatsappOptIn: whatsappOptIn === true,
      couponCode: discount > 0 ? cleanCoupon : undefined,
      idempotencyKey: idempotencyKey || undefined,
      subtotal,
      discount,
      delivery,
      tax,
      total
    });

    await Cart.findOneAndUpdate({ user: req.user._id }, { $set: { items: [] } });

    let emailSent = false;
    if (order?._id && order?.orderId) {
      emailSent = await sendOrderConfirmationEmail({
        order,
        customer: { name: req.user.name, email: req.user.email }
      });
      if (order.whatsappOptIn) await queueWhatsAppNotification(order, 'order_confirmation', phone, orderWhatsAppParameters(order));
      const adminNumber = process.env.WHATSAPP_ADMIN_NUMBER;
      if (adminNumber) {
        const products = order.items.map(item => `${item.name} x ${item.quantity}`).join(', ');
        await queueWhatsAppNotification(order, 'admin_new_order', adminNumber, [
          order.shippingAddress.name, order.shippingAddress.phone, order.orderId, products,
          `INR ${Number(order.total).toFixed(2)}`, order.paymentMethod,
          new Date(order.createdAt).toLocaleDateString('en-IN')
        ]);
      }
    }

    res.status(201).json({ ...order.toObject(), emailSent });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

r.get('/orders/my-orders', protect, storefrontUser, async (req, res, next) => {
  try {
    res.json(await Order.find({ user: req.user._id }).sort({ createdAt: -1 }));
  } catch (e) {
    next(e);
  }
});

r.post('/whatsapp/withdraw', protect, userOnly, async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user._id, whatsappOptIn: true });
    await Promise.all(orders.map(async order => {
      order.whatsappOptIn = false;
      for (const notification of order.whatsappNotifications) {
        if (notification.type !== 'admin_new_order' && notification.status === 'pending') {
          notification.status = 'withdrawn';
          notification.error = 'Customer withdrew WhatsApp consent';
        }
      }
      await order.save();
    }));
    res.json({ message: 'WhatsApp order updates withdrawn for your existing orders.' });
  } catch (error) { res.status(400).json({ message: error.message || 'Could not update WhatsApp consent.' }); }
});

r.get('/orders/:id', protect, async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid order ID' });
    }
    const q = { _id: req.params.id };
    if (req.user.role !== 'admin') q.user = req.user._id;
    const o = await Order.findOne(q).populate('user', 'name email');
    if (!o) return res.status(404).json({ message: 'Order not found' });
    res.json(o);
  } catch (e) {
    next(e);
  }
});

r.get('/orders', protect, adminOnly, async (req, res, next) => {
  try {
    res.json(await Order.find().populate('user', 'name email').sort({ createdAt: -1 }));
  } catch (e) {
    next(e);
  }
});

r.put('/orders/:id/status', protect, adminOnly, async (req, res) => {
  try {
    const allowedStatuses = ['Pending', 'Processing', 'Confirmed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'];
    const { status } = req.body;
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid order status' });
    }
    const existing = await Order.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Order not found' });
    if (existing.status === status) return res.json(await Order.findById(req.params.id).populate('user', 'name email'));
    const update = { status };
    if (status === 'Delivered') update.paymentStatus = 'Paid';
    const order = await Order.findByIdAndUpdate(req.params.id, update, { new: true }).populate('user', 'name email');
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.whatsappOptIn) await queueWhatsAppNotification(order, 'order_status', order.shippingAddress.phone, orderWhatsAppParameters(order));
    res.json(order);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

r.post('/admin/orders/:id/whatsapp/:notificationId/retry', protect, adminOnly, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    const notification = order.whatsappNotifications.id(req.params.notificationId);
    if (!notification) return res.status(404).json({ message: 'WhatsApp notification not found' });
    if (notification.status === 'withdrawn') return res.status(409).json({ message: 'This customer withdrew WhatsApp consent.' });
    if (notification.type !== 'admin_new_order' && !order.whatsappOptIn) return res.status(409).json({ message: 'This customer withdrew WhatsApp consent.' });
    if (notification.status !== 'failed') return res.status(409).json({ message: 'Only failed notifications can be retried.' });
    const to = notification.type === 'admin_new_order' ? process.env.WHATSAPP_ADMIN_NUMBER : order.shippingAddress.phone;
    const params = notification.type === 'admin_new_order'
      ? [order.shippingAddress.name, order.shippingAddress.phone, order.orderId, order.items.map(item => `${item.name} x ${item.quantity}`).join(', '), `INR ${Number(order.total).toFixed(2)}`, order.paymentMethod, new Date(order.createdAt).toLocaleDateString('en-IN')]
      : orderWhatsAppParameters({ ...order.toObject(), status: notification.statusValue || order.status });
    const retryOrder = await Order.findOneAndUpdate(
      { _id: order._id, whatsappNotifications: { $elemMatch: { _id: notification._id, status: 'failed' } } },
      { $set: { 'whatsappNotifications.$.status': 'pending', 'whatsappNotifications.$.error': '', 'whatsappNotifications.$.lastAttemptAt': new Date() } },
      { new: true }
    );
    if (!retryOrder) return res.status(409).json({ message: 'This notification has already been retried.' });
    scheduleWhatsAppTask(() => deliverWhatsAppNotification(retryOrder._id, notification._id, notification.type, to, params));
    res.status(202).json({ message: 'WhatsApp notification retry queued.' });
  } catch (error) { res.status(400).json({ message: error.message || 'Could not retry WhatsApp notification.' }); }
});

// ============ USER PROFILE, PASSWORD & ADDRESSES ============

r.put('/users/profile', protect, storefrontUser, async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();

    if (!name || !email) {
      return res.status(400).json({ message: 'Name and email are required' });
    }
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: 'Enter a valid email address' });
    }
    if (phone && !mobileRegex.test(phone)) {
      return res.status(400).json({ message: 'Enter a valid 10-digit mobile number' });
    }

    const duplicate = await User.findOne({ email, _id: { $ne: req.user._id } });
    if (duplicate) {
      return res.status(409).json({ message: 'This email is already registered' });
    }

    const update = { name, email, phone };
    if (req.body.gender !== undefined) update.gender = String(req.body.gender || '').trim();
    if (req.body.dateOfBirth !== undefined) update.dateOfBirth = req.body.dateOfBirth ? new Date(req.body.dateOfBirth) : null;
    if (req.body.avatar !== undefined) update.avatar = String(req.body.avatar || '');

    const u = await User.findByIdAndUpdate(
      req.user._id,
      update,
      { new: true, runValidators: true }
    );
    res.json(formatUser(u));
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

r.put('/users/password', protect, storefrontUser, async (req, res) => {
  try {
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current and new passwords are required' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters' });
    }

    const u = await User.findById(req.user._id).select('+password');
    if (!u || !(await bcrypt.compare(currentPassword, u.password))) {
      return res.status(401).json({ message: 'Current password is incorrect' });
    }

    u.password = await bcrypt.hash(newPassword, 12);
    await u.save();
    res.json({ message: 'Password updated successfully' });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

r.get('/users/addresses', protect, storefrontUser, (req, res) => {
  res.json(req.user.addresses || []);
});

r.post('/users/addresses', protect, storefrontUser, async (req, res) => {
  try {
    const type = String(req.body.type || 'Home').trim();
    const fullName = String(req.body.fullName || '').trim();
    const mobile = String(req.body.mobile || '').trim();
    const house = String(req.body.house || '').trim();
    const area = String(req.body.area || '').trim();
    const city = String(req.body.city || '').trim();
    const state = String(req.body.state || '').trim();
    const pincode = String(req.body.pincode || '').trim();

    if (!fullName || !mobile || !house || !city || !state || !pincode) {
      return res.status(400).json({ message: 'All required address fields must be filled' });
    }
    if (!mobileRegex.test(mobile)) {
      return res.status(400).json({ message: 'Enter a valid 10-digit mobile number' });
    }
    if (!pincodeRegex.test(pincode)) {
      return res.status(400).json({ message: 'Enter a valid 6-digit pincode' });
    }

    const u = await User.findById(req.user._id);
    const makeDefault = Boolean(req.body.isDefault) || u.addresses.length === 0;
    if (makeDefault) {
      u.addresses.forEach((a) => { a.isDefault = false; });
    }
    u.addresses.push({ type, fullName, mobile, house, area, city, state, pincode, isDefault: makeDefault });
    await u.save();
    res.status(201).json(u.addresses);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

r.put('/users/addresses/:addressId', protect, storefrontUser, async (req, res) => {
  try {
    const u = await User.findById(req.user._id);
    const addr = u.addresses.id(req.params.addressId);
    if (!addr) return res.status(404).json({ message: 'Address not found' });

    const mobile = String(req.body.mobile || addr.mobile).trim();
    const pincode = String(req.body.pincode || addr.pincode).trim();
    if (!mobileRegex.test(mobile)) return res.status(400).json({ message: 'Enter a valid 10-digit mobile number' });
    if (!pincodeRegex.test(pincode)) return res.status(400).json({ message: 'Enter a valid 6-digit pincode' });

    if (req.body.type !== undefined) addr.type = String(req.body.type || 'Home').trim();
    addr.fullName = String(req.body.fullName || addr.fullName).trim();
    addr.mobile = mobile;
    addr.house = String(req.body.house || addr.house).trim();
    if (req.body.area !== undefined) addr.area = String(req.body.area || '').trim();
    addr.city = String(req.body.city || addr.city).trim();
    addr.state = String(req.body.state || addr.state).trim();
    addr.pincode = pincode;

    if (req.body.isDefault === true) {
      u.addresses.forEach((a) => { a.isDefault = String(a._id) === String(req.params.addressId); });
    }

    await u.save();
    res.json(u.addresses);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

r.put('/users/addresses/:addressId/default', protect, storefrontUser, async (req, res) => {
  try {
    const u = await User.findById(req.user._id);
    const target = u.addresses.id(req.params.addressId);
    if (!target) return res.status(404).json({ message: 'Address not found' });

    u.addresses.forEach((a) => {
      a.isDefault = String(a._id) === String(req.params.addressId);
    });
    await u.save();
    res.json(u.addresses);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

r.delete('/users/addresses/:addressId', protect, storefrontUser, async (req, res) => {
  try {
    const u = await User.findById(req.user._id);
    const target = u.addresses.id(req.params.addressId);
    if (!target) return res.status(404).json({ message: 'Address not found' });
    const wasDefault = target.isDefault;
    target.deleteOne();
    if (wasDefault && u.addresses.length > 0) {
      u.addresses[0].isDefault = true;
    }
    await u.save();
    res.json(u.addresses);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

// ============ ADMIN USER MANAGEMENT ============

r.get('/users', protect, adminOnly, async (req, res, next) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    const orderCounts = await Order.aggregate([
      { $group: { _id: '$user', count: { $sum: 1 } } }
    ]);
    const countMap = Object.fromEntries(orderCounts.map((o) => [String(o._id), o.count]));
    res.json(users.map((u) => ({ ...u.toObject(), orderCount: countMap[String(u._id)] || 0 })));
  } catch (e) {
    next(e);
  }
});

r.put('/users/:id/status', protect, adminOnly, async (req, res) => {
  try {
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot change your own active status' });
    }
    const u = await User.findByIdAndUpdate(
      req.params.id,
      { isActive: Boolean(req.body.isActive) },
      { new: true }
    ).select('-password');
    if (!u) return res.status(404).json({ message: 'Customer not found' });
    res.json(u);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

r.delete('/users/:id', protect, adminOnly, async (req, res) => {
  try {
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot delete your own account' });
    }
    const u = await User.findByIdAndDelete(req.params.id);
    if (!u) return res.status(404).json({ message: 'Customer not found' });
    res.json({ message: 'Customer deleted' });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

// ============ ADMIN DASHBOARD, REPORTS & SETTINGS ============

function getPeriodRange(period) {
  const now = new Date();
  const start = new Date(now);
  if (period === 'today') {
    start.setHours(0, 0, 0, 0);
  } else if (period === 'week') {
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
  } else if (period === 'year') {
    start.setMonth(0, 1);
    start.setHours(0, 0, 0, 0);
  } else {
    start.setDate(start.getDate() - 29);
    start.setHours(0, 0, 0, 0);
  }
  const span = now.getTime() - start.getTime();
  const prevStart = new Date(start.getTime() - Math.max(span, 86400000));
  return { start, prevStart, now };
}

r.get('/admin/dashboard', protect, adminOnly, async (req, res, next) => {
  try {
    const period = req.query.period || 'week';
    const { start, prevStart } = getPeriodRange(period);
    const dateFormat = period === 'year' ? '%Y-%m' : '%Y-%m-%d';

    const [
      ordersCount,
      customersCount,
      productsCount,
      lowStock,
      periodTotals,
      prevPeriodTotals,
      salesTrend,
      recentOrders,
      topProducts,
      salesByCategory
    ] = await Promise.all([
      Order.countDocuments(),
      User.countDocuments({ role: 'user' }),
      Product.countDocuments(),
      Product.countDocuments({ isActive: true, stock: { $lte: 5 } }),
      Order.aggregate([
        { $match: { status: { $ne: 'Cancelled' }, createdAt: { $gte: start } } },
        { $group: { _id: null, sales: { $sum: '$total' }, orders: { $sum: 1 } } }
      ]),
      Order.aggregate([
        { $match: { status: { $ne: 'Cancelled' }, createdAt: { $gte: prevStart, $lt: start } } },
        { $group: { _id: null, sales: { $sum: '$total' }, orders: { $sum: 1 } } }
      ]),
      Order.aggregate([
        { $match: { status: { $ne: 'Cancelled' }, createdAt: { $gte: start } } },
        {
          $group: {
            _id: { $dateToString: { format: dateFormat, date: '$createdAt' } },
            orders: { $sum: 1 },
            sales: { $sum: '$total' }
          }
        },
        { $sort: { _id: 1 } }
      ]),
      Order.find().populate('user', 'name email').sort({ createdAt: -1 }).limit(6),
      Order.aggregate([
        { $match: { status: { $ne: 'Cancelled' } } },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.product',
            name: { $first: '$items.name' },
            image: { $first: '$items.image' },
            unitsSold: { $sum: '$items.quantity' },
            revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } }
          }
        },
        { $sort: { unitsSold: -1 } },
        { $limit: 4 }
      ]),
      Order.aggregate([
        { $match: { status: { $ne: 'Cancelled' } } },
        { $unwind: '$items' },
        {
          $lookup: {
            from: 'products',
            localField: 'items.product',
            foreignField: '_id',
            as: 'prod'
          }
        },
        { $unwind: { path: '$prod', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'categories',
            localField: 'prod.category',
            foreignField: '_id',
            as: 'cat'
          }
        },
        { $unwind: { path: '$cat', preserveNullAndEmptyArrays: true } },
        {
          $group: {
            _id: { $ifNull: ['$cat.name', 'Other'] },
            sales: { $sum: { $multiply: ['$items.price', '$items.quantity'] } }
          }
        },
        { $sort: { sales: -1 } }
      ])
    ]);

    const currentSales = periodTotals[0]?.sales || 0;
    const prevSales = prevPeriodTotals[0]?.sales || 0;
    const currentOrders = periodTotals[0]?.orders || 0;
    const prevOrders = prevPeriodTotals[0]?.orders || 0;

    const allSalesAgg = await Order.aggregate([
      { $match: { status: { $ne: 'Cancelled' } } },
      { $group: { _id: null, total: { $sum: '$total' } } }
    ]);

    const calcChange = (curr, prev) => {
      if (!prev) return curr > 0 ? 100 : 0;
      return Math.round(((curr - prev) / prev) * 100);
    };

    res.json({
      admin: { name: req.user.name, email: req.user.email },
      summary: {
        sales: currentSales || allSalesAgg[0]?.total || 0,
        orders: ordersCount,
        customers: customersCount,
        products: productsCount,
        salesChange: calcChange(currentSales, prevSales),
        ordersChange: calcChange(currentOrders, prevOrders),
        lowStock
      },
      salesTrend,
      salesByCategory,
      recentOrders,
      topProducts
    });
  } catch (e) {
    next(e);
  }
});

r.get('/admin/reports', protect, adminOnly, async (req, res, next) => {
  try {
    const monthly = await Order.aggregate([
      { $match: { status: { $ne: 'Cancelled' } } },
      { $group: { _id: { $month: '$createdAt' }, orders: { $sum: 1 }, revenue: { $sum: '$total' } } },
      { $sort: { _id: 1 } }
    ]);
    res.json(monthly);
  } catch (e) {
    next(e);
  }
});

r.get('/admin/settings', protect, adminOnly, async (req, res, next) => {
  try {
    let settings = await Setting.findOne();
    if (!settings) settings = await Setting.create({});
    res.json(settings);
  } catch (e) {
    next(e);
  }
});

r.put('/admin/settings', protect, adminOnly, async (req, res) => {
  try {
    let settings = await Setting.findOne();
    if (!settings) settings = new Setting();
    settings.storeName = String(req.body.storeName || settings.storeName).trim();
    settings.contactEmail = String(req.body.contactEmail || settings.contactEmail).trim();
    settings.contactNumber = String(req.body.contactNumber || settings.contactNumber).trim();
    settings.businessAddress = String(req.body.businessAddress ?? settings.businessAddress).trim();
    await settings.save();
    res.json(settings);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

r.get('/settings', async (req, res, next) => {
  try {
    let settings = await Setting.findOne();
    if (!settings) settings = await Setting.create({});
    res.json(settings);
  } catch (e) {
    next(e);
  }
});

// ============ CONTACT & NEWSLETTER ============

r.post('/contact', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const subject = String(req.body.subject || '').trim();
    const message = String(req.body.message || '').trim();

    if (!name || !email || !subject || !message) {
      return res.status(400).json({ message: 'All contact form fields are required' });
    }
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: 'Enter a valid email address' });
    }

    const doc = await Contact.create({ name, email, subject, message });
    res.status(201).json(doc);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

r.get('/contact', protect, adminOnly, async (req, res, next) => {
  try {
    res.json(await Contact.find().sort({ createdAt: -1 }));
  } catch (e) {
    next(e);
  }
});

r.post('/newsletter', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!email || !emailRegex.test(email)) {
      return res.status(400).json({ message: 'Enter a valid email address' });
    }
    await Newsletter.findOneAndUpdate({ email }, { email }, { upsert: true, new: true });
    res.status(201).json({ message: 'Subscribed successfully!' });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

export default r;
