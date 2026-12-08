require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const User = require('../models/User');
const Service = require('../models/Service');
const ProviderProfile = require('../models/ProviderProfile');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Notification = require('../models/Notification');

const dataDir = process.env.SAHULAT_DATA_DIR || path.join(process.env.USERPROFILE || '', 'Downloads', 'Sahulat_Data_Pack', 'Sahulat_Data_Pack', 'clean');

const csvRows = (file) => {
  const text = fs.readFileSync(file, 'utf8');
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const keys = header.split(',').map(v => v.trim());
  return lines.filter(Boolean).map(line => {
    const values = line.split(',').map(v => v.trim());
    return Object.fromEntries(keys.map((key, i) => [key, (values[i] || '').replace(/^"|"$/g, '').replace(/""/g, '"').trim()]));
  });
};

async function seed() {
  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all([
    User.deleteMany({}),
    Service.deleteMany({}),
    ProviderProfile.deleteMany({}),
    Booking.deleteMany({}),
    Payment.deleteMany({}),
    Notification.deleteMany({})
  ]);

  const admin = await User.create({ name: 'Sahulat Admin', email: 'admin@sahulat.pk', password: 'Admin@123', role: 'Admin' });
  const customer = await User.create({ name: 'Areeba Memon', email: 'customer@sahulat.pk', password: 'Customer@123', role: 'Customer', area: 'North Nazimabad', walletBalance: 100000 });
  const provider = await User.create({ name: 'Demo Provider', email: 'provider@sahulat.pk', password: 'Provider@123', role: 'Provider', area: 'DHA' });

  const serviceRows = csvRows(path.join(dataDir, 'services.csv'));
  const services = await Service.insertMany(serviceRows.map(row => ({
    serviceId: row.service_id,
    category: row.category,
    name: row.service_name,
    minPrice: Number(row.min_price_pkr),
    maxPrice: Number(row.max_price_pkr)
  })));

  const providerJson = JSON.parse(fs.readFileSync(path.join(dataDir, 'providers.json'), 'utf8'));
  for (const row of providerJson.slice(0, 30)) {
    const service = services.find(item => item.serviceId === row.service_id);
    if (!service) continue;
    const user = await User.create({
      name: row.provider_name,
      email: `${row.provider_id.toLowerCase()}@provider.sahulat.pk`,
      password: 'Provider@123',
      role: 'Provider',
      area: row.areas_served.split(';')[0]
    });
    await ProviderProfile.create({
      user: user._id,
      providerId: row.provider_id,
      name: row.provider_name,
      service: service._id,
      areasServed: row.areas_served.split(';'),
      ratingAvg: row.rating_avg,
      verified: Boolean(row.verified)
    });
  }
  const demoService = services.find(item => item.serviceId === 'S001');
  await ProviderProfile.create({
    user: provider._id,
    providerId: 'P-DEMO',
    name: provider.name,
    service: demoService._id,
    areasServed: ['DHA', 'Clifton', 'PECHS'],
    ratingAvg: 4.8,
    verified: true
  });
  const demoProfile = await ProviderProfile.findOne({ providerId: 'P-DEMO' });

  const booking = await Booking.create({
    customer: customer._id,
    provider: provider._id,
    providerProfile: demoProfile._id,
    service: demoService._id,
    area: 'DHA',
    address: 'Synthetic demo address',
    scheduledFor: new Date(Date.now() + 86400000),
    quotedPrice: 3500,
    status: 'Requested',
    statusHistory: [{ status: 'Requested', changedBy: customer._id }]
  });
  await Notification.create({
    recipient: provider._id,
    title: 'New booking',
    message: `${booking.trackingNumber} - AC Repair`,
    booking: booking._id
  });

  console.log('Sahulat seed complete');
  console.log('Admin: admin@sahulat.pk / Admin@123');
  console.log('Customer: customer@sahulat.pk / Customer@123');
  console.log('Provider: provider@sahulat.pk / Provider@123');
  await mongoose.disconnect();
}

seed().catch(error => {
  console.error(error);
  mongoose.disconnect();
  process.exit(1);
});
