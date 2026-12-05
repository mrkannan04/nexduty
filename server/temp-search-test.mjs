import mongoose from "mongoose";
import dotenv from "dotenv";
import http from "http";
import { Skill } from "./src/models/Skill.js";
import { WorkerProfile } from "./src/models/WorkerProfile.js";

dotenv.config({ path: "./.env" });

const connect = async () => {
  await mongoose.connect(process.env.MONGO_URI);
};

const close = async () => {
  await mongoose.disconnect();
};

const listSkills = async () => {
  const skills = await Skill.find().lean();
  console.log("SKILLS:", skills.map((s) => ({ name: s.name, slug: s.slug, category: s.category, id: s._id })));
};

const listWorkers = async () => {
  const workers = await WorkerProfile.find().populate("primarySkill secondarySkill", "name slug category").lean();
  console.log("WORKERS:", JSON.stringify(workers, null, 2));
};

const callSearch = async (skill) => {
  const query = `lat=28.6139&lng=77.209&skill=${encodeURIComponent(skill)}`;
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "localhost",
        port: 5000,
        path: `/api/v1/search/workers?${query}`,
        method: "GET",
        headers: {
          Cookie: "", // no auth
        },
      },
      (res) => {
        let body = "";
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () => resolve({ statusCode: res.statusCode, body }));
      }
    );
    req.on("error", reject);
    req.end();
  });
};

const main = async () => {
  await connect();
  await listSkills();
  await listWorkers();
  const r = await callSearch("plumber");
  console.log("SEARCH RESPONSE", r.statusCode, r.body);
  await close();
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});