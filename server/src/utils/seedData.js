import mongoose from "mongoose";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import path from "path";
import { fileURLToPath } from "url";

// Load models
import { User } from "../models/User.js";
import { WorkerProfile } from "../models/WorkerProfile.js";
import { EmployerProfile } from "../models/EmployerProfile.js";
import { Skill } from "../models/Skill.js";
import { Job } from "../models/Job.js";
import { Review } from "../models/Review.js";
import { Wallet } from "../models/Wallet.js";
import { Transaction } from "../models/Transaction.js";

// Load env vars (assuming running from /server dir via npm run seed)
dotenv.config({ path: "./.env" });

const MOCK_SKILLS = [
  { name: "Plumber", slug: "plumber", category: "Construction & Maintenance", description: "Pipe and water systems" },
  { name: "Electrician", slug: "electrician", category: "Construction & Maintenance", description: "Wiring and electrical repair" },
  { name: "Carpenter", slug: "carpenter", category: "Construction & Maintenance", description: "Woodwork and furniture" },
  { name: "Cleaner", slug: "cleaner", category: "Domestic", description: "House and office cleaning" },
  { name: "Driver", slug: "driver", category: "Transport", description: "Personal and commercial driving" },
  { name: "Security Guard", slug: "security-guard", category: "Security", description: "Asset and personal protection" },
];

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB Connected for Seeding...");
  } catch (error) {
    console.error("Error connecting to MongoDB:", error);
    process.exit(1);
  }
};

const destroyData = async () => {
  try {
    await User.deleteMany();
    await WorkerProfile.deleteMany();
    await EmployerProfile.deleteMany();
    await Skill.deleteMany();
    await Job.deleteMany();
    await Review.deleteMany();
    await Wallet.deleteMany();
    await Transaction.deleteMany();

    console.log("Data Destroyed!");
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
};

const importData = async () => {
  try {
    await destroyData(); // Clear old data first

    // 1. Create Skills
    const createdSkills = await Skill.insertMany(MOCK_SKILLS);
    console.log("Skills Seeded");

    // 2. Create Users
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash("password123", salt);

    // Create Admin
    await User.create({ phone: "+919999999999", phoneNumber: "+919999999999", role: "admin", isPhoneVerified: true });

    // Create Employers
    const empUsers = await User.insertMany([
      { phone: "+918888888881", phoneNumber: "+918888888881", role: "give2work", isPhoneVerified: true },
      { phone: "+918888888882", phoneNumber: "+918888888882", role: "give2work", isPhoneVerified: true },
    ]);

    // Create Workers
    const workerUsers = await User.insertMany([
      { phone: "+917777777771", phoneNumber: "+917777777771", role: "ready2work", isPhoneVerified: true },
      { phone: "+917777777772", phoneNumber: "+917777777772", role: "ready2work", isPhoneVerified: true },
      { phone: "+917777777773", phoneNumber: "+917777777773", role: "ready2work", isPhoneVerified: true },
    ]);

    console.log("Users Seeded");

    // 3. Create Employer Profiles
    const empProfiles = await EmployerProfile.insertMany([
      {
        userId: empUsers[0]._id,
        fullName: "Rahul Sharma",
        companyName: "Sharma Builders",
        email: "rahul@sharmabuilders.com",
      },
      {
        userId: empUsers[1]._id,
        fullName: "Priya Singh",
        companyName: "Individual",
        email: "priya@gmail.com",
      },
    ]);

    // 4. Create Employer Wallets
    for (let emp of empUsers) {
      await Wallet.create({ userId: emp._id, userType: "employer", balance: 5000 });
    }

    // 5. Create Worker Profiles
    const coordsList = [
      [77.209, 28.6139], // Delhi
      [77.21, 28.62],
      [77.19, 28.63],
    ];

    const workerProfiles = await WorkerProfile.insertMany([
      {
        userId: workerUsers[0]._id,
        fullName: "Raju Plumber",
        primarySkill: createdSkills[0]._id,
        dailyRate: 600,
        hourlyRate: 100,
        verificationStatus: "verified",
        isAvailable: true,
        trustScore: 98,
        level: 3,
        xpPoints: 1200,
        totalJobsCompleted: 12,
        avgRating: 4.8,
        location: { type: "Point", coordinates: [77.209, 28.6139] },
      },
      {
        userId: workerUsers[1]._id,
        fullName: "Amit Electrician",
        primarySkill: createdSkills[1]._id,
        dailyRate: 800,
        hourlyRate: 150,
        verificationStatus: "verified",
        isAvailable: true,
        trustScore: 95,
        level: 2,
        xpPoints: 800,
        totalJobsCompleted: 8,
        avgRating: 4.5,
        location: { type: "Point", coordinates: [77.21, 28.62] },
      },
      {
        userId: workerUsers[2]._id,
        fullName: "Suresh Carpenter",
        primarySkill: createdSkills[2]._id,
        dailyRate: 1000,
        hourlyRate: 200,
        verificationStatus: "verified",
        isAvailable: true,
        trustScore: 100,
        level: 5,
        xpPoints: 2600,
        totalJobsCompleted: 26,
        avgRating: 5.0,
        location: { type: "Point", coordinates: [77.19, 28.63] },
      },
    ]);

    // 6. Create Worker Wallets
    for (let w of workerUsers) {
      await Wallet.create({ userId: w._id, userType: "worker", balance: 1000, totalEarned: 5000 });
    }

    console.log("Profiles & Wallets Seeded");

    // 7. Create Jobs
    const jobs = await Job.insertMany([
      {
        jobId: "ND-100001",
        employerId: empProfiles[0]._id,
        workerId: workerProfiles[0]._id,
        title: "Fix leaky pipe in bathroom",
        description: "Need urgent fix for a broken pipe on the 2nd floor.",
        workDate: new Date(),
        startTime: "10:00 AM",
        duration: "2 hours",
        budget: 500,
        negotiatedPrice: 500,
        status: "completed",
        paymentStatus: "paid",
        location: { type: "Point", coordinates: [77.21, 28.61], address: "CP, Delhi" },
      },
      {
        jobId: "ND-100002",
        employerId: empProfiles[1]._id,
        workerId: workerProfiles[1]._id,
        title: "Install ceiling fans",
        description: "Install 3 ceiling fans in the new apartment.",
        workDate: new Date(Date.now() + 86400000), // Tomorrow
        startTime: "12:00 PM",
        duration: "3 hours",
        budget: 900,
        negotiatedPrice: 900,
        status: "accepted",
        paymentStatus: "pending",
        location: { type: "Point", coordinates: [77.22, 28.62], address: "South Ex, Delhi" },
      },
    ]);

    console.log("Jobs Seeded");

    // 8. Create Reviews
    await Review.create({
      jobId: jobs[0]._id,
      reviewerId: empUsers[0]._id,
      workerId: workerProfiles[0]._id,
      rating: 5,
      comment: "Raju was extremely quick and fixed the pipe beautifully.",
      tags: ["Punctual", "Professional", "Skilled"],
    });

    console.log("Reviews Seeded");
    console.log("🎉 Data Import Complete!");
    process.exit();
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
};

connectDB().then(() => {
  if (process.argv[2] === "-d") {
    destroyData().then(() => process.exit());
  } else {
    importData();
  }
});
