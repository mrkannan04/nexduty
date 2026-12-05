const axios = require("axios");
(async () => {
  const urls = [
    'http://localhost:5000/api/v1/search/workers?lat=11.351937&lng=77.713608&maxDistance=25000&minRating=0&sortBy=trust&skill=Plumber',
    'http://localhost:5000/api/v1/search/workers?lat=28.6139&lng=77.209&maxDistance=25000&minRating=0&sortBy=trust&skill=Plumber',
    'http://localhost:5000/api/v1/search/workers?lat=28.6139&lng=77.209&maxDistance=250000&minRating=0&sortBy=trust&skill=Plumber'
  ];
  for (const url of urls) {
    try {
      const res = await axios.get(url);
      console.log('RESULT', url, JSON.stringify(res.data));
    } catch (err) {
      console.error('ERROR', url, err.response?.status, err.response?.data || err.message);
    }
  }
  process.exit(0);
})();
