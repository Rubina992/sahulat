const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const { protect, authorize } = require('../middleware/authMiddleware');
const Service = require('../models/Service');
const ProviderProfile = require('../models/ProviderProfile');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Notification = require('../models/Notification');
const User = require('../models/User');

const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (['application/pdf', 'image/jpeg', 'image/png'].includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only PDF, JPG and PNG documents are allowed'));
  }
});

const emit = (req, event, room, payload) => {
  if (req.app.locals.io) req.app.locals.io.to(room).emit(event, payload);
};

router.get('/services', async (req, res) => {
  res.json(await Service.find().sort({ category: 1, name: 1 }));
});

router.get('/providers', async (req, res) => {
  const filter = req.query.category ? {} : {};
  const providers = await ProviderProfile.find(filter).populate('service').populate('user', 'name area');
  res.json(providers);
});

router.post('/providers/apply', protect, authorize('Provider'), upload.array('documents', 5), async (req, res) => {
  const { serviceId, areasServed } = req.body;
  const service = await Service.findOne({ serviceId });
  if (!service) return res.status(400).json({ message: 'Invalid service' });

  const documents = (req.files || []).map(file => ({
    originalName: file.originalname,
    fileName: file.filename,
    mimeType: file.mimetype,
    path: `/uploads/${file.filename}`
  }));
  const profile = await ProviderProfile.findOneAndUpdate(
    { user: req.user._id },
    {
      user: req.user._id,
      name: req.user.name,
      service: service._id,
      areasServed: Array.isArray(areasServed) ? areasServed : String(areasServed || '').split(',').map(v => v.trim()).filter(Boolean),
      $push: { documents: { $each: documents } }
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  res.status(201).json(profile);
});

router.get('/providers/pending', protect, authorize('Admin'), async (req, res) => {
  res.json(await ProviderProfile.find({ verified: false }).populate('service').populate('user', 'name email'));
});

router.patch('/providers/:id/verification', protect, authorize('Admin'), async (req, res) => {
  const profile = await ProviderProfile.findById(req.params.id);
  if (!profile) return res.status(404).json({ message: 'Provider profile not found' });
  profile.verified = req.body.verified === true;
  await profile.save();
  res.json(profile);
});

router.post('/bookings', protect, authorize('Customer'), async (req, res) => {
  const { serviceId, providerProfileId, area, address = '', scheduledFor, quotedPrice } = req.body;
  const service = await Service.findById(serviceId);
  if (!service) return res.status(400).json({ message: 'Invalid service' });
  if (!area || !scheduledFor || !Number.isFinite(Number(quotedPrice))) {
    return res.status(400).json({ message: 'Area, schedule and quoted price are required' });
  }
  let provider = null;
  let providerProfile = null;
  if (providerProfileId) {
    providerProfile = await ProviderProfile.findById(providerProfileId);
    if (!providerProfile || !providerProfile.verified) return res.status(400).json({ message: 'Provider is not verified' });
    provider = providerProfile.user;
  }
  const booking = await Booking.create({
    customer: req.user._id,
    provider,
    providerProfile,
    service: service._id,
    area,
    address,
    scheduledFor,
    quotedPrice: Number(quotedPrice),
    statusHistory: [{ status: 'Requested', changedBy: req.user._id }]
  });
  if (provider) {
    await Notification.create({
      recipient: provider,
      title: 'New job assigned',
      message: `${booking.trackingNumber} - ${service.name}`,
      booking: booking._id
    });
    emit(req, 'booking:new', `provider:${provider}`, await booking.populate(['customer', 'provider', 'service', 'providerProfile']));
  }
  res.status(201).json(await booking.populate(['customer', 'provider', 'service', 'providerProfile']));
});

router.get('/bookings', protect, async (req, res) => {
  let filter = {};
  if (req.user.role === 'Customer') filter.customer = req.user._id;
  if (req.user.role === 'Provider') filter.provider = req.user._id;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.area) filter.area = new RegExp(req.query.area, 'i');
  const bookings = await Booking.find(filter).populate('customer provider service providerProfile').sort({ createdAt: -1 });
  res.json(bookings);
});

router.get('/bookings/tracking/:trackingNumber', async (req, res) => {
  const booking = await Booking.findOne({ trackingNumber: req.params.trackingNumber })
    .select('trackingNumber area status scheduledFor createdAt service')
    .populate('service', 'name category');
  if (!booking) return res.status(404).json({ message: 'Booking not found' });
  res.json(booking);
});

router.get('/bookings/:id', protect, async (req, res) => {
  const booking = await Booking.findById(req.params.id).populate('customer provider service providerProfile');
  if (!booking) return res.status(404).json({ message: 'Booking not found' });
  const owns = booking.customer._id.toString() === req.user._id.toString();
  const assigned = booking.provider && booking.provider._id.toString() === req.user._id.toString();
  if (!owns && !assigned && req.user.role !== 'Admin') return res.status(403).json({ message: 'Forbidden' });
  res.json(booking);
});

router.patch('/bookings/:id/status', protect, authorize('Provider', 'Admin'), async (req, res) => {
  const { status } = req.body;
  const allowed = ['Requested', 'Accepted', 'On the way', 'In Progress', 'Completed', 'Cancelled'];
  if (!allowed.includes(status)) return res.status(400).json({ message: 'Invalid status' });
  const booking = await Booking.findById(req.params.id);
  if (!booking) return res.status(404).json({ message: 'Booking not found' });
  if (req.user.role === 'Provider' && (!booking.provider || booking.provider.toString() !== req.user._id.toString())) {
    return res.status(403).json({ message: 'This job is not assigned to you' });
  }
  if (booking.statusHistory.some(h => h.status === status)) return res.json(booking);
  booking.status = status;
  booking.statusHistory.push({ status, changedBy: req.user._id });
  await booking.save();

  await Notification.create({
    recipient: booking.customer,
    title: 'Booking status updated',
    message: `${booking.trackingNumber} is now ${status}`,
    booking: booking._id
  });
  const payload = await Booking.findById(booking._id).populate('customer provider service');
  emit(req, 'booking:status', `customer:${booking.customer}`, payload);
  emit(req, 'booking:status', `provider:${booking.provider}`, payload);
  res.json(payload);
});

router.post('/payments', protect, authorize('Customer'), async (req, res) => {
  const { bookingId, idempotencyKey } = req.body;
  if (!bookingId || !idempotencyKey) return res.status(400).json({ message: 'bookingId and idempotencyKey are required' });

  const existing = await Payment.findOne({ idempotencyKey });
  if (existing) {
    if (existing.customer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    return res.json(existing);
  }

  const booking = await Booking.findById(bookingId);
  if (!booking) return res.status(404).json({ message: 'Booking not found' });
  if (booking.customer.toString() !== req.user._id.toString()) return res.status(403).json({ message: 'Forbidden' });
  if (booking.paid) return res.status(409).json({ message: 'Booking already paid' });

  const customer = await User.findOneAndUpdate(
    { _id: req.user._id, walletBalance: { $gte: booking.quotedPrice } },
    { $inc: { walletBalance: -booking.quotedPrice } },
    { new: true }
  );
  if (!customer) return res.status(400).json({ message: 'Insufficient Sahulat Wallet balance' });

  let payment;
  try {
    payment = await Payment.create({
      booking: booking._id,
      customer: req.user._id,
      amount: booking.quotedPrice,
      idempotencyKey,
      receiptNumber: `RCPT-${booking.trackingNumber}`
    });
  } catch (error) {
    await User.updateOne({ _id: req.user._id }, { $inc: { walletBalance: booking.quotedPrice } });
    if (error.code === 11000) return res.json(await Payment.findOne({ $or: [{ idempotencyKey }, { booking: booking._id }] }));
    throw error;
  }
  booking.paid = true;
  await booking.save();
  res.status(201).json(payment);
});

router.get('/payments/booking/:bookingId', protect, async (req, res) => {
  const booking = await Booking.findById(req.params.bookingId);
  if (!booking) return res.status(404).json({ message: 'Booking not found' });
  const canRead = req.user.role === 'Admin' || booking.customer.toString() === req.user._id.toString();
  if (!canRead) return res.status(403).json({ message: 'Forbidden' });
  const payment = await Payment.findOne({ booking: booking._id });
  if (!payment) return res.status(404).json({ message: 'Payment not found' });
  res.json(payment);
});

router.get('/notifications', protect, async (req, res) => {
  const notifications = await Notification.find({ recipient: req.user._id }).sort({ createdAt: -1 }).limit(50);
  res.json({ unreadCount: await Notification.countDocuments({ recipient: req.user._id, unread: true }), notifications });
});

router.patch('/notifications/read', protect, async (req, res) => {
  await Notification.updateMany({ recipient: req.user._id, unread: true }, { $set: { unread: false } });
  res.json({ unreadCount: 0 });
});

router.get('/admin/summary', protect, authorize('Admin'), async (req, res) => {
  const [byStatus, byCategory, byArea, payments] = await Promise.all([
    Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Booking.aggregate([{ $lookup: { from: 'services', localField: 'service', foreignField: '_id', as: 'serviceInfo' } }, { $unwind: '$serviceInfo' }, { $group: { _id: '$serviceInfo.category', count: { $sum: 1 } } }]),
    Booking.aggregate([{ $group: { _id: '$area', count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 10 }]),
    Payment.aggregate([{ $group: { _id: null, revenue: { $sum: '$amount' } } }])
  ]);
  res.json({ byStatus, byCategory, byArea, revenue: payments[0]?.revenue || 0 });
});

module.exports = router;
