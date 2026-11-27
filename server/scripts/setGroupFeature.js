/**
 * Turn a group feature (e.g. the 'rideshare' ski carpool board) on or off for one group.
 * There is deliberately no UI toggle: features are switched on per group by an operator.
 *
 * Run:
 *   node scripts/setGroupFeature.js --find 스키            # list matching groups, change nothing
 *   node scripts/setGroupFeature.js <groupId> rideshare     # turn it on
 *   node scripts/setGroupFeature.js <groupId> rideshare --off
 * Idempotent ($addToSet / $pull).
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Group = require('../models/Group');
const { GROUP_FEATURES } = require('../constants/rides');

async function run() {
  const args = process.argv.slice(2);
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set.');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI);

  if (args[0] === '--find') {
    const safe = String(args[1] || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rows = await Group.find({ name: { $regex: safe, $options: 'i' } })
      .select('name status city memberCount features').lean();
    for (const g of rows) {
      console.log(`${g._id}  ${g.name}  [${g.status}] ${g.city || ''} members=${g.memberCount} features=${(g.features || []).join(',') || '-'}`);
    }
    if (!rows.length) console.log('No groups match.');
    return;
  }

  const [groupId, feature] = args;
  const off = args.includes('--off');
  if (!mongoose.Types.ObjectId.isValid(groupId) || !GROUP_FEATURES.includes(feature)) {
    console.error(`Usage: node scripts/setGroupFeature.js <groupId> <${GROUP_FEATURES.join('|')}> [--off]`);
    process.exit(1);
  }
  const update = off ? { $pull: { features: feature } } : { $addToSet: { features: feature } };
  const group = await Group.findByIdAndUpdate(groupId, update, { new: true }).select('name features').lean();
  if (!group) {
    console.error('Group not found.');
    process.exit(1);
  }
  console.log(`✅ ${group.name}: features = [${group.features.join(', ')}]`);
}

run()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
