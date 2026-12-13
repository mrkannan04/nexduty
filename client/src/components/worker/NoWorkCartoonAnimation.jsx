import { motion } from "framer-motion";

/**
 * Compact cartoon exploration animation displayed in Worker Dashboard
 * when there are no active jobs around ("Find Work" empty state).
 */
export default function NoWorkCartoonAnimation() {
  return (
    <div className="relative w-52 h-36 mx-auto mb-3 select-none" aria-hidden="true">
      {/* Subtle radar ripple behind explorer */}
      <motion.div
        animate={{ scale: [0.85, 1.25, 0.85], opacity: [0.35, 0.08, 0.35] }}
        transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
        className="absolute inset-x-10 bottom-3 h-10 rounded-full bg-orange-400/20 dark:bg-orange-500/20 blur-xs"
      />

      <svg
        viewBox="0 0 220 140"
        className="w-full h-full overflow-visible"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Soft Sky Backdrop Pill */}
        <rect
          x="18"
          y="10"
          width="184"
          height="112"
          rx="28"
          className="fill-orange-50/90 dark:fill-slate-800/80 stroke-orange-200/70 dark:stroke-slate-700"
          strokeWidth="1.5"
        />

        {/* Floating Cloud 1 */}
        <motion.g
          animate={{ x: [-4, 8, -4] }}
          transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
        >
          <path
            d="M44 40 C44 35, 51 33, 55 36 C58 31, 66 33, 66 38 C70 38, 72 43, 68 45 L46 45 C42 45, 41 41, 44 40 Z"
            className="fill-white dark:fill-slate-700"
          />
        </motion.g>

        {/* Floating Question / Radar Spark */}
        <motion.g
          animate={{ y: [0, -5, 0], opacity: [0.65, 1, 0.65] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
        >
          <circle cx="164" cy="37" r="10" className="fill-amber-100 dark:fill-amber-900/50" />
          <text x="164" y="41" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#EA580C">
            ?
          </text>
        </motion.g>

        {/* Winding Trail / Horizon Ground */}
        <path
          d="M34 106 Q110 96 186 106"
          stroke="#FDBA74"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="6 6"
          opacity="0.7"
        />

        {/* Walking / Exploring Cartoon Worker Character */}
        <motion.g
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
        >
          {/* Shadow */}
          <ellipse cx="105" cy="108" rx="22" ry="4.5" fill="#EA580C" opacity="0.16" />

          {/* Legs */}
          <motion.line
            x1="97"
            y1="88"
            x2="92"
            y2="104"
            stroke="#1E293B"
            strokeWidth="5"
            strokeLinecap="round"
            animate={{ x2: [90, 96, 90] }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.line
            x1="112"
            y1="88"
            x2="117"
            y2="104"
            stroke="#1E293B"
            strokeWidth="5"
            strokeLinecap="round"
            animate={{ x2: [119, 113, 119] }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
          />
          {/* Boots */}
          <ellipse cx="92" cy="105" rx="5.5" ry="3" fill="#EA580C" />
          <ellipse cx="117" cy="105" rx="5.5" ry="3" fill="#EA580C" />

          {/* Torso / Overalls */}
          <rect x="89" y="60" width="32" height="31" rx="11" fill="#F97316" />
          <rect x="94" y="64" width="22" height="24" rx="6" fill="#2563EB" />
          {/* Pocket & Tool */}
          <rect x="100" y="72" width="10" height="7" rx="2" fill="#1D4ED8" />

          {/* Head */}
          <circle cx="105" cy="45" r="15" fill="#F5C29B" />
          {/* Cute Cheeks & Eyes */}
          <circle cx="100" cy="46" r="2" fill="#0F172A" />
          <circle cx="111" cy="46" r="2" fill="#0F172A" />
          <circle cx="96" cy="50" r="2.2" fill="#FB7185" opacity="0.45" />
          <circle cx="114" cy="50" r="2.2" fill="#FB7185" opacity="0.45" />
          <path d="M101 52 Q105 55 109 52" stroke="#7C2D12" strokeWidth="1.8" strokeLinecap="round" />

          {/* Orange Cartoon Hard-Hat */}
          <path d="M89 41 C89 27, 121 27, 121 41 Z" fill="#FB923C" />
          <rect x="86" y="39" width="38" height="4.5" rx="2.2" fill="#EA580C" />
          <rect x="102" y="29" width="6" height="9" rx="2" fill="#FED7AA" />

          {/* Searching Arm + Animated Magnifying Glass */}
          <motion.g
            style={{ originX: "118px", originY: "66px" }}
            animate={{ rotate: [-10, 14, -10] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          >
            <path d="M118 66 Q131 64 139 58" stroke="#F5C29B" strokeWidth="5" strokeLinecap="round" />
            {/* Magnifier Handle */}
            <line x1="138" y1="58" x2="147" y2="51" stroke="#475569" strokeWidth="4" strokeLinecap="round" />
            {/* Magnifier Lens */}
            <circle cx="155" cy="44" r="10.5" fill="#E0F2FE" fillOpacity="0.82" stroke="#0284C7" strokeWidth="3" />
            <path d="M150 40 A6 6 0 0 1 157 38" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
          </motion.g>
        </motion.g>
      </svg>
    </div>
  );
}
