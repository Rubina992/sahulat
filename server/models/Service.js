const mongoose = require('mongoose');

const serviceSchema = new mongoose.Schema({
  serviceId: { type: String, unique: true, required: true },
  category: { type: String, required: true },
  name: { type: String, required: true },
  minPrice: { type: Number, required: true },
  maxPrice: { type: Number, required: true }
}, { timestamps: true });

module.exports = mongoose.model('Service', serviceSchema);
