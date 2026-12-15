// One-time: tie stays posted before the listing-form flow to the roomrent board.
//  - A stay whose host also wrote a roomrent post with the same title is linked to that post
//    (sourcePostId) — status syncs from then on, the hand-written body is left alone.
//  - A stay with no matching post gets a generated post, back-dated to the stay's creation.
// Dry run by default. Usage: node scripts/linkStaysToPosts.js [--apply]
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../db');
const Board = require('../models/Board');
const Post = require('../models/Post');
const StayListing = require('../models/StayListing');
const { upsertPostForStay, ROOMRENT_SLUG } = require('../utils/stayPost');

const APPLY = process.argv.includes('--apply');
// Titles were often retyped with a "[룸렌트]" / "[노스욕]" style tag on one side only
const norm = (t) => String(t || '').replace(/\[[^\]]*\]/g, '').replace(/\s+/g, '').toLowerCase();

(async () => {
  await connectDB();
  const board = await Board.findOne({ slug: ROOMRENT_SLUG }).select('_id').lean();
  if (!board) throw new Error('roomrent board missing');

  const stays = await StayListing.find({ sourcePostId: null });
  const posts = await Post.find({ boardId: board._id, stayId: null }).select('_id userId title').lean();
  const taken = new Set(
    (await StayListing.find({ sourcePostId: { $ne: null } }).select('sourcePostId').lean()).map((s) => String(s.sourcePostId)),
  );

  let linked = 0;
  let generated = 0;
  for (const stay of stays) {
    const match = posts.find((p) => !taken.has(String(p._id))
      && String(p.userId) === String(stay.host) && norm(p.title) === norm(stay.title));
    if (match) {
      taken.add(String(match._id));
      console.log(`link     ${stay._id} → post ${match._id}  ${stay.title}`);
      if (APPLY) {
        stay.sourcePostId = match._id;
        await stay.save();
        // Mirror the stay's current status onto the post (generated-body rules skip rewriting it)
        await upsertPostForStay(stay);
      }
      linked++;
    } else {
      console.log(`generate ${stay._id}  ${stay.title}`);
      if (APPLY) {
        const post = await upsertPostForStay(stay);
        if (post) {
          await Post.updateOne({ _id: post._id }, { $set: { createdAt: stay.createdAt } }, { timestamps: false });
        }
      }
      generated++;
    }
  }
  console.log(`${APPLY ? 'applied' : 'dry run'}: ${linked} linked, ${generated} generated`);
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
