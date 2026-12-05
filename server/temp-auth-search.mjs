import http from 'http';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { User } from './src/models/User.js';

dotenv.config({ path: './.env' });

const phone = '+918888888881';

const request = (options, body = null) => new Promise((resolve, reject) => {
  const req = http.request(options, (res) => {
    let data = '';
    res.on('data', (chunk) => data += chunk);
    res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body: data }));
  });
  req.on('error', reject);
  if (body) req.write(body);
  req.end();
});

const getOtp = async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const user = await User.findOne({ phone }).lean();
  await mongoose.disconnect();
  return user?.otp;
};

const main = async () => {
  console.log('Sending OTP...');
  await request({ hostname: '127.0.0.1', port: 5000, path: '/api/v1/auth/send-otp', method: 'POST', headers: { 'Content-Type': 'application/json' } }, JSON.stringify({ phone }));
  const otp = await getOtp();
  if (!otp) throw new Error('No OTP found.');
  console.log('Using OTP:', otp);
  const verify = await request(
    { hostname: '127.0.0.1', port: 5000, path: '/api/v1/auth/verify-otp', method: 'POST', headers: { 'Content-Type': 'application/json' } },
    JSON.stringify({ phone, otp })
  );
  console.log('VERIFY STATUS', verify.statusCode);
  const cookies = verify.headers['set-cookie'] || [];
  const cookieHeader = cookies.map((c) => c.split(';')[0]).join('; ');
  console.log('COOKIE', cookieHeader);
  const search = await request(
    {
      hostname: '127.0.0.1',
      port: 5000,
      path: '/api/v1/search/workers?lat=28.6139&lng=77.209&skill=plumber',
      method: 'GET',
      headers: { Cookie: cookieHeader },
    }
  );
  console.log('SEARCH STATUS', search.statusCode);
  console.log(search.body);
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});