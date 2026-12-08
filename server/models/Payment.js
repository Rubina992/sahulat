const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', unique: true, required: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  amount: { type: Number, required: true, min: 0 },
  method: { type: String, default: 'Sahulat Wallet' },
  idempotencyKey: { type: String, unique: true, required: true },
  receiptNumber: { type: String, unique: true, required: true },
  status: { type: String, enum: ['Paid', 'Refunded'], default: 'Paid' }
}, { timestamps: true });

module.exports = mongoose.model('Payment', paymentSchema);
