const SYNONYM_GROUPS = [
  ["plumb", "plumber", "plumbing", "pipe"],
  ["electr", "electrician", "electrical", "wiring"],
  ["carpent", "carpenter", "carpentry", "wood"],
  ["paint", "painter", "painting"],
  ["mason", "masonry", "mistri", "brick"],
  ["clean", "cleaner", "cleaning", "maid", "housekeep"],
  ["driv", "driver", "driving", "chauffeur"],
  ["weld", "welder", "welding"],
  ["secur", "security", "guard", "watchman"],
  ["cook", "cook", "chef", "kitchen"],
  ["hvac", "ac", "air condition", "cooling"],
  ["deliver", "delivery", "courier", "rider"],
  ["it", "it support", "tech", "computer"],
  ["garden", "gardener", "gardening"],
];

export const expandSkillTerms = (raw) => {
  if (!raw) return [];
  const baseTerms = String(raw)
    .toLowerCase()
    .split(/[,/|]+/)
    .map((t) => t.trim())
    .filter((t) => t && t !== "all skills" && t !== "all" && t !== "general");

  const expanded = new Set(baseTerms);
  for (const term of baseTerms) {
    for (const group of SYNONYM_GROUPS) {
      if (group.some((g) => term.includes(g) || g.includes(term))) {
        group.forEach((g) => expanded.add(g));
      }
    }
  }
  return Array.from(expanded);
};

export const workerMatchesSkillOrCategory = (worker, query) => {
  const terms = expandSkillTerms(query);
  if (terms.length === 0) return true;

  const haystack = [
    worker.primarySkill?.name,
    worker.primarySkill?.category,
    worker.customCategory,
    worker.natureOfWork,
    worker.fullName,
    ...(Array.isArray(worker.workTypes) ? worker.workTypes : []),
    ...(Array.isArray(worker.workType) ? worker.workType : []),
    ...(Array.isArray(worker.secondarySkills)
      ? worker.secondarySkills.map((s) => s?.skill?.name || s?.skill?.category || s?.name || s)
      : []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return terms.some((t) => haystack.includes(t));
};
