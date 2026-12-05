import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { WorkerProfile } from './src/models/WorkerProfile.js';
import { Skill } from './src/models/Skill.js';

dotenv.config({ path: './.env' });
await mongoose.connect(process.env.MONGO_URI);
const skill = await Skill.findOne({ name: /plumber/i }).lean();
console.log('skill', skill ? { _id: skill._id.toString(), name: skill.name, slug: skill.slug } : null);
const workers = await WorkerProfile.find({
  $or: [
    { primarySkill: skill?._id },
    { secondarySkill: skill?._id },
    { customCategory: /plumber/i },
  ],
}).lean();
console.log('workers count', workers.length);
for (const [index, worker] of workers.entries()) {
  console.log(
    index,
    worker._id.toString(),
    worker.fullName,
    'primary', worker.primarySkill?.toString(),
    'secondary', JSON.stringify(worker.secondarySkill),
    'custom', worker.customCategory,
    'available', worker.isAvailable,
    'verified', worker.verificationStatus,
    'rating', worker.avgRating,
    'loc', JSON.stringify(worker.location?.coordinates)
  );
}
await mongoose.disconnect();
