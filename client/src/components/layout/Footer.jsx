import { Link } from "react-router";
import { Zap, Share2, Globe, ExternalLink, Phone, Mail, MapPin } from "lucide-react";

const FOOTER_LINKS = {
  "For Workers": [
    { label: "How to Join", href: "#" },
    { label: "Skill Categories", href: "#" },
    { label: "Earnings Guide", href: "#" },
    { label: "Badge System", href: "#" },
    { label: "Worker App", href: "#" },
  ],
  "For Employers": [
    { label: "Post a Job", href: "#" },
    { label: "Search Workers", href: "#" },
    { label: "Pricing Plans", href: "#" },
    { label: "Enterprise", href: "#" },
    { label: "Employer App", href: "#" },
  ],
  Company: [
    { label: "About Us", href: "#" },
    { label: "Careers", href: "#" },
    { label: "Blog", href: "#" },
    { label: "Press Kit", href: "#" },
    { label: "Contact", href: "#" },
  ],
  Support: [
    { label: "Help Center", href: "#" },
    { label: "Safety Center", href: "#" },
    { label: "Privacy Policy", href: "#" },
    { label: "Terms of Service", href: "#" },
    { label: "Cookie Policy", href: "#" },
  ],
};

export default function Footer() {
  return (
    <footer className="bg-slate-50 border-t border-slate-200/80 text-slate-600">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-8 mb-10">
          {/* Brand column */}
          <div className="lg:col-span-2">
            <Link to="/" className="flex items-center gap-2.5 mb-4">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center shadow-sm">
                <Zap size={18} className="text-white fill-white" />
              </div>
              <span className="text-xl font-black text-slate-900">
                Nex<span className="text-orange-500">Duty</span>
              </span>
            </Link>
            <p className="text-sm leading-relaxed mb-5 text-slate-500">
              India's fast, reliable on-demand workforce platform. Connecting verified
              workers and employers in real time.
            </p>
            <div className="space-y-2 text-sm text-slate-600">
              <div className="flex items-center gap-2">
                <Phone size={14} className="text-orange-500" />
                <span>+91 98765 43210</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail size={14} className="text-orange-500" />
                <span>support@nexduty.com</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin size={14} className="text-orange-500" />
                <span>Bangalore, Karnataka, India</span>
              </div>
            </div>
          </div>

          {/* Link columns */}
          {Object.entries(FOOTER_LINKS).map(([title, links]) => (
            <div key={title}>
              <h4 className="font-bold text-slate-900 mb-3.5 text-sm">{title}</h4>
              <ul className="space-y-2">
                {links.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      className="text-sm text-slate-500 hover:text-orange-600 transition-colors duration-200"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom bar */}
        <div className="border-t border-slate-200/80 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-slate-500">
            © 2026 NexDuty Technologies Pvt. Ltd. All rights reserved.
          </p>
          <div className="flex items-center gap-4 text-slate-400">
            <a href="#" className="hover:text-orange-500 transition-colors">
              <Share2 size={16} />
            </a>
            <a href="#" className="hover:text-orange-500 transition-colors">
              <Globe size={16} />
            </a>
            <a href="#" className="hover:text-orange-500 transition-colors">
              <ExternalLink size={16} />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
