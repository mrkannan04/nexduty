import { useState } from "react";
import { Plus, Check } from "lucide-react";

const SKILL_CATEGORIES = [
  "Plumber", "Electrician", "Carpenter", "Mason", "Painter",
  "AC Technician", "Welder", "Driver", "Security Guard",
  "Cook", "Maid", "Babysitter", "Cleaner",
  "Delivery Executive", "Helper / Loader", "IT Support", "Event Staff",
];

const WORK_NATURES = [
  "On-Demand / Instant",
  "Daily Wage",
  "Full Time",
  "Part Time",
  "Contract Work",
  "Emergency 24x7",
];

const LANGUAGES = ["English", "Hindi", "Tamil", "Telugu", "Kannada", "Malayalam", "Marathi", "Bengali"];

export default function StepSkills({ data, updateData }) {
  const [customSecondary, setCustomSecondary] = useState("");

  const secondarySkills = Array.isArray(data.secondarySkill) ? data.secondarySkill : [];
  const workTypes = Array.isArray(data.workTypes) ? data.workTypes : [];
  const languages = Array.isArray(data.languages) ? data.languages : [];

  const handlePrimaryChange = (e) => {
    const val = e.target.value;
    updateData({
      primarySkill: val,
      secondarySkill: secondarySkills.filter((s) => s !== val),
    });
  };

  const toggleItem = (field, list, item) => {
    const next = list.includes(item)
      ? list.filter((x) => x !== item)
      : [...list, item];
    updateData({ [field]: next });
  };

  const addCustomSecondary = () => {
    const trimmed = customSecondary.trim();
    if (!trimmed) return;
    if (!secondarySkills.includes(trimmed) && trimmed !== data.primarySkill) {
      updateData({ secondarySkill: [...secondarySkills, trimmed] });
    }
    setCustomSecondary("");
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Skills & Nature of Work</h2>
        <p className="text-sm text-gray-500 mt-1">
          Choose your primary skill, secondary skills, and the type of work you want to receive.
        </p>
      </div>

      {/* Primary Skill */}
      <div className="space-y-1.5">
        <label className="block text-sm font-semibold text-gray-700 ml-1">Primary Skill *</label>
        <select
          name="primarySkill"
          value={data.primarySkill}
          onChange={handlePrimaryChange}
          className="w-full h-[46px] px-4 bg-gray-50 border border-gray-200 rounded-2xl text-gray-900 outline-none focus:bg-white focus:border-orange-500 focus:ring-4 focus:ring-orange-500/10 transition-all duration-200"
        >
          <option value="">Select your main skill</option>
          {SKILL_CATEGORIES.map((skill) => (
            <option key={skill} value={skill}>{skill}</option>
          ))}
        </select>
      </div>

      {/* Secondary Skills */}
      <div className="pt-4 border-t border-gray-100 space-y-3">
        <div>
          <h3 className="text-base font-bold text-gray-900">Secondary Skills</h3>
          <p className="text-xs text-gray-500">Pick extra skills so you appear in more employer searches.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {SKILL_CATEGORIES.filter((s) => s !== data.primarySkill).map((skill) => {
            const active = secondarySkills.includes(skill);
            return (
              <button
                key={skill}
                type="button"
                onClick={() => toggleItem("secondarySkill", secondarySkills, skill)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                  active
                    ? "bg-orange-500 text-white border-orange-500 shadow-sm"
                    : "bg-gray-50 text-gray-700 border-gray-200 hover:border-orange-300 hover:bg-orange-50"
                }`}
              >
                {active && <Check size={12} />}
                {skill}
              </button>
            );
          })}
          {secondarySkills
            .filter((s) => !SKILL_CATEGORIES.includes(s))
            .map((custom) => (
              <button
                key={custom}
                type="button"
                onClick={() => toggleItem("secondarySkill", secondarySkills, custom)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-orange-500 text-white border border-orange-500 flex items-center gap-1"
              >
                <Check size={12} /> {custom} ×
              </button>
            ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={customSecondary}
            onChange={(e) => setCustomSecondary(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCustomSecondary())}
            placeholder="Add another secondary skill (e.g. CCTV Repair)"
            className="flex-1 h-10 px-3.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 outline-none focus:bg-white focus:border-orange-500"
          />
          <button
            type="button"
            onClick={addCustomSecondary}
            className="px-3.5 h-10 bg-orange-50 text-orange-600 border border-orange-200 rounded-xl text-xs font-bold hover:bg-orange-100 flex items-center gap-1"
          >
            <Plus size={14} /> Add
          </button>
        </div>
      </div>

      {/* Nature of Work */}
      <div className="pt-4 border-t border-gray-100 space-y-3">
        <div>
          <h3 className="text-base font-bold text-gray-900">Nature of Work</h3>
          <p className="text-xs text-gray-500">Select how and when you prefer to work.</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {WORK_NATURES.map((type) => {
            const active = workTypes.includes(type);
            return (
              <button
                key={type}
                type="button"
                onClick={() => toggleItem("workTypes", workTypes, type)}
                className={`px-4 py-2 rounded-xl border text-sm font-semibold transition-all duration-200 flex items-center gap-1.5 ${
                  active
                    ? "bg-amber-500 text-white border-amber-500 shadow-sm"
                    : "bg-white text-gray-700 border-gray-200 hover:border-amber-300 hover:bg-amber-50"
                }`}
              >
                {active && <Check size={14} />}
                {type}
              </button>
            );
          })}
        </div>
      </div>

      {/* Languages */}
      <div className="pt-4 border-t border-gray-100 space-y-2.5">
        <h3 className="text-base font-bold text-gray-900">Languages Known</h3>
        <div className="flex flex-wrap gap-2">
          {LANGUAGES.map((lang) => {
            const active = languages.includes(lang);
            return (
              <button
                key={lang}
                type="button"
                onClick={() => toggleItem("languages", languages, lang)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                  active
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-gray-50 text-gray-700 border-gray-200 hover:border-blue-300"
                }`}
              >
                {lang}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
