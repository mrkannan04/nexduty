/**
 * Crisp built-in cartoon SVG avatars for Workers and Employers.
 * Stored by short ID (`avatar:<id>`) in profile.photoUrl so they work reliably
 * offline, online, and across serverless deployments without broken external links.
 */

function makeCartoonSvg({ bg1, bg2, skin, hair, shirt, accent, badge, glasses = false, hat = null, smile = "happy" }) {
  const hatSvg =
    hat === "hardhat"
      ? `<path d="M22 44 C22 21, 78 21, 78 44 Z" fill="#F97316"/><rect x="17" y="42" width="66" height="6" rx="3" fill="#EA580C"/><rect x="45" y="24" width="10" height="16" rx="3" fill="#FDBA74"/>`
      : hat === "cap"
      ? `<path d="M24 44 C24 23, 76 23, 76 44 Z" fill="${accent}"/><path d="M22 42 L84 44 C84 48, 72 49, 22 46 Z" fill="${accent}"/>`
      : hat === "chef"
      ? `<path d="M26 42 C18 32, 26 20, 38 22 C44 13, 58 13, 64 22 C76 20, 82 32, 74 42 Z" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/><rect x="27" y="39" width="46" height="7" rx="2" fill="#F1F5F9"/>`
      : "";

  const hairSvg =
    hat === "hardhat" || hat === "cap" || hat === "chef"
      ? `<path d="M26 45 C26 52, 29 56, 30 56 C30 48, 70 48, 70 56 C71 56, 74 52, 74 45 Z" fill="${hair}"/>`
      : `<path d="M24 50 C22 25, 42 18, 52 20 C68 18, 78 28, 76 50 C73 38, 65 34, 50 35 C35 34, 27 39, 24 50 Z" fill="${hair}"/>`;

  const glassesSvg = glasses
    ? `<rect x="33" y="49" width="13" height="10" rx="3" fill="none" stroke="#1E293B" stroke-width="2.2"/><rect x="54" y="49" width="13" height="10" rx="3" fill="none" stroke="#1E293B" stroke-width="2.2"/><line x1="46" y1="53" x2="54" y2="53" stroke="#1E293B" stroke-width="2.2"/>`
    : "";

  const mouthSvg =
    smile === "grin"
      ? `<path d="M41 64 Q50 72 59 64 Z" fill="#FFFFFF"/><path d="M41 64 Q50 72 59 64" fill="none" stroke="#7C2D12" stroke-width="2" stroke-linecap="round"/>`
      : `<path d="M42 64 Q50 71 58 64" fill="none" stroke="#7C2D12" stroke-width="2.4" stroke-linecap="round"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="100" height="100" rx="24" fill="url(#bg)"/>
    <circle cx="84" cy="18" r="14" fill="#FFFFFF" opacity="0.14"/>
    <circle cx="14" cy="84" r="18" fill="#FFFFFF" opacity="0.1"/>
    <!-- Body / Shoulders -->
    <path d="M16 100 C18 76, 34 72, 50 72 C66 72, 82 76, 84 100 Z" fill="${shirt}"/>
    <path d="M41 72 L50 85 L59 72 Z" fill="${accent}" opacity="0.9"/>
    <!-- Neck -->
    <rect x="44" y="65" width="12" height="11" rx="5" fill="${skin}"/>
    <!-- Ears -->
    <circle cx="27" cy="54" r="5" fill="${skin}"/>
    <circle cx="73" cy="54" r="5" fill="${skin}"/>
    <!-- Head -->
    <rect x="28" y="30" width="44" height="42" rx="21" fill="${skin}"/>
    ${hairSvg}
    ${hatSvg}
    <!-- Eyes & Brows -->
    <path d="M36 47 Q40 44 44 47" fill="none" stroke="${hair}" stroke-width="2" stroke-linecap="round"/>
    <path d="M56 47 Q60 44 64 47" fill="none" stroke="${hair}" stroke-width="2" stroke-linecap="round"/>
    <circle cx="40" cy="54" r="2.8" fill="#0F172A"/>
    <circle cx="60" cy="54" r="2.8" fill="#0F172A"/>
    <circle cx="41" cy="53" r="0.9" fill="#FFFFFF"/>
    <circle cx="61" cy="53" r="0.9" fill="#FFFFFF"/>
    ${glassesSvg}
    <!-- Cheeks & Smile -->
    <circle cx="35" cy="60" r="3" fill="#FB7185" opacity="0.35"/>
    <circle cx="65" cy="60" r="3" fill="#FB7185" opacity="0.35"/>
    ${mouthSvg}
    <!-- Tiny Role Emblem -->
    <circle cx="80" cy="82" r="11" fill="#FFFFFF" opacity="0.94"/>
    <text x="80" y="86" text-anchor="middle" font-size="11">${badge}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const CARTOON_AVATARS = [
  {
    id: "avatar:worker-builder",
    label: "Site Builder",
    roleHint: "worker",
    spec: { bg1: "#FFEDD5", bg2: "#FDBA74", skin: "#F3B68F", hair: "#1E293B", shirt: "#EA580C", accent: "#FACC15", badge: "👷", hat: "hardhat", smile: "grin" },
  },
  {
    id: "avatar:worker-electric",
    label: "Spark Tech",
    roleHint: "worker",
    spec: { bg1: "#FEF3C7", bg2: "#FCD34D", skin: "#E5A37E", hair: "#312E81", shirt: "#2563EB", accent: "#F59E0B", badge: "⚡", hat: "cap", glasses: true, smile: "happy" },
  },
  {
    id: "avatar:worker-plumber",
    label: "Fix Master",
    roleHint: "worker",
    spec: { bg1: "#DBEAFE", bg2: "#93C5FD", skin: "#F6C2A3", hair: "#451A03", shirt: "#0284C7", accent: "#38BDF8", badge: "🔧", hat: "cap", smile: "grin" },
  },
  {
    id: "avatar:worker-chef",
    label: "Master Cook",
    roleHint: "worker",
    spec: { bg1: "#DCFCE7", bg2: "#86EFAC", skin: "#D9926E", hair: "#171717", shirt: "#16A34A", accent: "#FFFFFF", badge: "🍳", hat: "chef", smile: "happy" },
  },
  {
    id: "avatar:worker-driver",
    label: "Swift Driver",
    roleHint: "worker",
    spec: { bg1: "#E0E7FF", bg2: "#A5B4FC", skin: "#F1B592", hair: "#0F172A", shirt: "#4F46E5", accent: "#F97316", badge: "🚗", glasses: true, smile: "happy" },
  },
  {
    id: "avatar:worker-artisan",
    label: "Craft Star",
    roleHint: "worker",
    spec: { bg1: "#FCE7F3", bg2: "#F9A8D4", skin: "#C9825E", hair: "#292524", shirt: "#DB2777", accent: "#FDE047", badge: "🎨", hat: "hardhat", smile: "grin" },
  },
  {
    id: "avatar:employer-lead",
    label: "Team Lead",
    roleHint: "employer",
    spec: { bg1: "#DBEAFE", bg2: "#60A5FA", skin: "#F3B68F", hair: "#1E293B", shirt: "#1E3A8A", accent: "#93C5FD", badge: "💼", glasses: true, smile: "happy" },
  },
  {
    id: "avatar:employer-founder",
    label: "Founder",
    roleHint: "employer",
    spec: { bg1: "#EDE9FE", bg2: "#C4B5FD", skin: "#E5A37E", hair: "#27272A", shirt: "#6D28D9", accent: "#FDE68A", badge: "🏢", smile: "grin" },
  },
  {
    id: "avatar:employer-studio",
    label: "Studio Host",
    roleHint: "employer",
    spec: { bg1: "#CCFBF1", bg2: "#5EEAD4", skin: "#F6C2A3", hair: "#3F2305", shirt: "#0F766E", accent: "#99F6E4", badge: "✨", glasses: true, smile: "happy" },
  },
  {
    id: "avatar:employer-ops",
    label: "Site Ops",
    roleHint: "employer",
    spec: { bg1: "#FEE2E2", bg2: "#FCA5A5", skin: "#C9825E", hair: "#18181B", shirt: "#B91C1C", accent: "#FECACA", badge: "📋", smile: "happy" },
  },
  {
    id: "avatar:employer-home",
    label: "Home Owner",
    roleHint: "employer",
    spec: { bg1: "#FEF9C3", bg2: "#FDE047", skin: "#F1B592", hair: "#422006", shirt: "#0369A1", accent: "#BAE6FD", badge: "🏠", smile: "grin" },
  },
  {
    id: "avatar:employer-pro",
    label: "Smart Hirer",
    roleHint: "employer",
    spec: { bg1: "#E0F2FE", bg2: "#7DD3FC", skin: "#D9926E", hair: "#0F172A", shirt: "#334155", accent: "#38BDF8", badge: "⭐", glasses: true, smile: "happy" },
  },
].map((item) => ({
  ...item,
  dataUri: makeCartoonSvg(item.spec),
}));

const AVATAR_MAP = Object.fromEntries(CARTOON_AVATARS.map((a) => [a.id, a.dataUri]));

export function getCartoonAvatarUri(avatarId) {
  return AVATAR_MAP[avatarId] || "";
}

export function isCartoonAvatarId(value) {
  return typeof value === "string" && value.trim().startsWith("avatar:");
}
