const mongoose = require('mongoose');

const providerProfileSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', unique: true, sparse: true },
  providerId: { type: String, unique: true, sparse: true },
  name: { type: String, required: true },
  service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
  areasServed: [{ type: String }],
  ratingAvg: { type: Number, default: 0 },
  verified: { type: Boolean, default: false },
  documents: [{
    originalName: String,
    fileName: String,
    mimeType: String,
    path: String,
    uploadedAt: { type: Date, default: Date.now }
  }]
}, { timestamps: true });

module.exports = mongoose.model('ProviderProfile', providerProfileSchema);
