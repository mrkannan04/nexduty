import http from 'http';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { User } from './src/models/User.js';

dotenv.config({ path: './.env' });

const phone = '+918888888881';

const sendOtp = () => {
  const data = JSON.stringify({ phone });
  const options = {
    hostname: 'localhost',
    port: 5000,
    path: '/api/v1/auth/send-otp',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(data),
    },
  };

  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        resolve({ statusCode: res.statusCode, headers: res.headers, body });
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
};

const getCurrentOtp = async () => {
  const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/nex';
  await mongoose.connect(uri);
  const user = await User.findOne({ phone }).lean();
  await mongoose.disconnect();
  return user?.otp || null;
};

const verifyOtp = (otpValue) => {
  const data = JSON.stringify({ phone, otp: otpValue });
  const options = {
    hostname: 'localhost',
    port: 5000,
    path: '/api/v1/auth/verify-otp',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(data),
    },
  };

  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        resolve({ statusCode: res.statusCode, headers: res.headers, body });
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
};

const callProtected = (path, cookieHeader) => {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: 'localhost', port: 5000, path, method: 'GET', headers: { Cookie: cookieHeader } }, (res) => {
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => resolve({ statusCode: res.statusCode, body }));
    });
    req.on('error', reject);
    req.end();
  });
};

const main = async () => {
  await sendOtp();
  const otpValue = await getCurrentOtp();
  console.log('CURRENT_OTP', otpValue);

  const verifyResult = await verifyOtp(otpValue);
  console.log('VERIFY_OTP', verifyResult.statusCode, verifyResult.body);

  if (verifyResult.statusCode !== 200) return;

  const cookies = verifyResult.headers['set-cookie'];
  const cookieHeader = cookies.map((c) => c.split(';')[0]).join('; ');

  const searchResult = await callProtected('/api/v1/search/workers?lat=28.6139&lng=77.209', cookieHeader);
  console.log('SEARCH_WORKERS', searchResult.statusCode, searchResult.body);

  const profileResult = await callProtected('/api/v1/employer/profile', cookieHeader);
  console.log('EMPLOYER_PROFILE', profileResult.statusCode, profileResult.body);
};

main().catch((err) => {
  console.error('ERROR', err);
  process.exit(1);
});
