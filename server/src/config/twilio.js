import twilio from "twilio";

let twilioClient = null;

const initializeTwilio = () => {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();

  if (!accountSid || !authToken) {
    console.warn(
      "⚠️  Twilio credentials not found in .env — Custom SMS OTP will be printed to server console instead."
    );
    twilioClient = null;
    return null;
  }

  try {
    twilioClient = twilio(accountSid, authToken);
    return twilioClient;
  } catch (error) {
    console.error("❌ Twilio client initialization failed:", error.message);
    twilioClient = null;
    return null;
  }
};

const getTwilioClient = () => {
  if (!twilioClient) {
    return initializeTwilio();
  }
  return twilioClient;
};

export { initializeTwilio, getTwilioClient };
