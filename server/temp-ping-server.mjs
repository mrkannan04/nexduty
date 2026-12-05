import http from 'http';

const options = {
  hostname: '127.0.0.1',
  port: 5000,
  path: '/api/v1/auth/send-otp',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
};

const req = http.request(options, (res) => {
  let data = '';
  res.on('data', (chunk) => { data += chunk; });
  res.on('end', () => {
    console.log('STATUS', res.statusCode);
    console.log('HEADERS', res.headers);
    console.log('BODY', data);
  });
});
req.on('error', (err) => {
  console.error('ERROR', err);
});
req.write(JSON.stringify({ phone: '+918888888881' }));
req.end();
