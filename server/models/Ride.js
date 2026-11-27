const mongoose = require('mongoose');
const { RIDE_AREAS, RIDE_RESORTS, RIDE_ROLES, RIDE_STATUSES, RIDE_LIMITS } = require('../constants/rides');

// Ski carpool post inside a group (only groups with Group.features including 'rideshare').
// Kept apart from Post: it is structured data people filter on (route, date, role), not an article.
const rideSchema = new mongoose.Schema({
  groupId: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  role: { type: String, enum: RIDE_ROLES, required: true },

  fromArea: { type: String, enum: RIDE_AREAS, required: true },
  fromSpot: { type: String, default: '', maxlength: RIDE_LIMITS.spotMax }, // e.g. "Finch station"
  toResort: { type: String, enum: RIDE_RESORTS, required: true },

  departAt: { type: Date, required: true },
  returnAt: { type: Date, default: null },
  flexible: { type: Boolean, default: false },

  // Driver: free seats. Passenger: people travelling.
  seats: { type: Number, required: true, min: 1, max: RIDE_LIMITS.seatsMax },
  pricePerSeat: { type: Number, default: null, min: 0, max: RIDE_LIMITS.priceMax }, // CAD, driver only
  skis: { type: Number, default: 0, min: 0, max: RIDE_LIMITS.gearMax },
  luggage: { type: Number, default: 0, min: 0, max: RIDE_LIMITS.gearMax },
  note: { type: String, default: '', maxlength: RIDE_LIMITS.noteMax },

  status: { type: String, enum: RIDE_STATUSES, default: 'open' },
}, { timestamps: true });

// The list query: one group's upcoming, not-closed trips in departure order
rideSchema.index({ groupId: 1, status: 1, departAt: 1 });

module.exports = mongoose.model('Ride', rideSchema);
