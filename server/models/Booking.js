const mongoose = require('mongoose');

const statusHistorySchema = new mongoose.Schema({
  status: { type: String, required: true },
  changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  changedAt: { type: Date, default: Date.now }
}, { _id: false });

const bookingSchema = new mongoose.Schema({
  trackingNumber: { type: String, unique: true, required: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  provider: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  providerProfile: { type: mongoose.Schema.Types.ObjectId, ref: 'ProviderProfile', default: null },
  service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
  area: { type: String, required: true },
  address: { type: String, trim: true, default: '' },
  scheduledFor: { type: Date, required: true },
  quotedPrice: { type: Number, required: true, min: 0 },
  status: {
    type: String,
    enum: ['Requested', 'Accepted', 'On the way', 'In Progress', 'Completed', 'Cancelled'],
    default: 'Requested'
  },
  statusHistory: [statusHistorySchema],
  paid: { type: Boolean, default: false }
}, { timestamps: true });

bookingSchema.pre('validate', async function () {
  if (this.trackingNumber) return;
  const year = new Date().getUTCFullYear();
  const latest = await this.constructor.findOne({ trackingNumber: new RegExp(`^SH-${year}-`) })
    .sort({ trackingNumber: -1 });
  const next = latest ? Number(latest.trackingNumber.split('-').pop()) + 1 : 1;
  this.trackingNumber = `SH-${year}-${String(next).padStart(4, '0')}`;
});

module.exports = mongoose.model('Booking', bookingSchema);
