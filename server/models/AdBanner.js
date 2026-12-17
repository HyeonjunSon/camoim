const mongoose = require('mongoose');

// A home banner (app home between hot topics and the free board; web home sidebar).
// Banners are the paid slot: anyone may post on the promo board, but only an admin puts
// a post in the banner. Tapping it opens `postId`.
const adBannerSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 60 }, // alt text + admin label
    imageUrl: { type: String, default: '' }, // '' = text banner (clients draw the title on a tinted card)
    postId: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true },
    startsAt: { type: Date, default: null }, // null = from now
    endsAt: { type: Date, default: null }, // null = until switched off
    active: { type: Boolean, default: true },
    views: { type: Number, default: 0 },
    clicks: { type: Number, default: 0 },
  },
  { timestamps: true }
);

adBannerSchema.index({ active: 1, createdAt: -1 });

module.exports = mongoose.model('AdBanner', adBannerSchema);
