import dotenv from 'dotenv';
import mongoose from 'mongoose';
import http from 'http';
import { User } from './src/models/User.js';
import { Skill } from './src/models/Skill.js';
import { WorkerProfile } from './src/models/WorkerProfile.js';

dotenv.config({ path: './.env' });

const phone = '+918888888881';

const sendOtp = () => {
  const data = JSON.stringify({ phone });
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: 'localhost',
        port: 5000,
        path: '/api/v1/auth/send-otp',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
        },
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => resolve({ statusCode: res.statusCode, body }));
      }
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
};

const getOtpFromDb = async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const user = await User.findOne({ phone }).lean();
  await mongoose.disconnect();
  return user?.otp;
};

const verifyOtp = (otp) => {
  const data = JSON.stringify({ phone, otp });
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: 'localhost',
        port: 5000,
        path: '/api/v1/auth/verify-otp',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
        },
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body }));
      }
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
};

const callProtected = (path, cookieHeader) =>
  new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: 'localhost',
        port: 5000,
        path,
        method: 'GET',
        headers: {
          Cookie: cookieHeader,
        },
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => resolve({ statusCode: res.statusCode, body }));
      }
    );
    req.on('error', reject);
    req.end();
  });

const main = async () => {
  await sendOtp();
  const otp = await getOtpFromDb();
  if (!otp) throw new Error('OTP not found in DB');

  const verifyResult = await verifyOtp(otp);
  if (verifyResult.statusCode !== 200) {
    console.error('failed verify', verifyResult);
    return;
  }
  const cookies = verifyResult.headers['set-cookie'];
  const cookieHeader = cookies.map((c) => c.split(';')[0]).join('; ');

  const skills = await Skill.find().lean();
  console.log('SKILLS', skills.map((s) => s.name));

  const workers = await WorkerProfile.find().populate('primarySkill secondarySkill', 'name slug category').lean();
  console.log('WORKER SKILLS', workers.map((w)=>({name:w.fullName,primary:w.primarySkill?.name,secondary:w.secondarySkill?.map(s=>s.name), customCategory:w.customCategory})));

  const path = '/api/v1/search/workers?lat=28.6139&lng=77.209&skill=plumber';
  const result = await callProtected(path, cookieHeader);
  console.log('SEARCH', result.statusCode, result.body);
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});