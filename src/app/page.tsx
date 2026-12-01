import Link from 'next/link';
import {
  Users,
  Radio,
  BarChart3,
  Shield,
  Lock,
  ArrowRight,
  WifiOff,
  CheckCircle2,
} from 'lucide-react';

export default function ReviewerShowcasePage() {
  return (
    <main className="min-h-screen bg-[#F4F6F3] text-[#111827] flex flex-col justify-between">
      <div className="max-w-5xl w-full mx-auto px-6 py-10 space-y-8">
        {/* Top Brand & Title */}
        <header className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 bg-[#E9EFEA] text-[#14532D] border border-[#C5D6C8] px-3.5 py-1 rounded-full text-xs font-bold tracking-wide">
            #AI4ELECTIONS HACKATHON • TRACK 2 PROTOTYPE
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-[#111827] tracking-tight">
            PU-Pulse Evaluation Hub
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Offline-capable Polling Unit support, 160-character HMAC-SHA256 2G SMS escalation,
            trained Logistics Delay Risk scoring, and guideline-grounded civic education.
          </p>
        </header>

        {/* Production Role-Isolation Note for Judges */}
        <section className="bg-white border border-[#D1D9D3] border-l-4 border-l-[#14532D] rounded-xl p-4 sm:p-5 shadow-sm flex items-start gap-3">
          <Lock className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" />
          <div className="text-xs text-slate-700 leading-relaxed space-y-1">
            <div className="font-bold text-[#111827]">
              Production Architecture Note (Role Separation)
            </div>
            <p>
              In live deployment, the root domain routes strictly to the public Voter &amp; Training
              portal (<code>/field</code>), while Election Day, Ward Support, and Operations portals
              live on separate, unlisted entry points with zero cross-links from public pages. All
              four isolated portals are indexed below solely for #AI4Elections judge evaluation.
            </p>
          </div>
        </section>

        {/* 4 Isolated Entry Points Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* 1. Public Voter & Trainee Portal */}
          <Link
            href="/field"
            className="group bg-white hover:border-[#14532D] border border-[#E2E8E4] rounded-xl p-6 shadow-sm transition flex flex-col justify-between space-y-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-[#E9EFEA] text-[#14532D] flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-[#E9EFEA] text-[#14532D]">
                  Public Portal • /field
                </span>
              </div>
              <div>
                <h2 className="text-base font-bold text-[#111827]">
                  Voter Guide &amp; Ad-Hoc Staff Training
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Online multi-turn AI grounded strictly in public 2026 electoral guidelines
                  (<code>temperature: 0.0</code>, strict abstention). Zero internal staff controls
                  exposed.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-[#EEF2EF] flex items-center justify-between text-xs">
              <span className="text-slate-500">Access: 1-Click Demo Sign-In or Email</span>
              <span className="font-semibold text-[#14532D] flex items-center gap-1 group-hover:translate-x-0.5 transition">
                Open Portal <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </Link>

          {/* 2. Unlisted Election Day Officer Companion */}
          <Link
            href="/election-day"
            className="group bg-white hover:border-[#14532D] border-2 border-[#14532D]/30 rounded-xl p-6 shadow-sm transition flex flex-col justify-between space-y-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-[#14532D] text-white flex items-center justify-center">
                  <WifiOff className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-amber-50 text-[#B45309] border border-amber-200">
                  Unlisted • /election-day
                </span>
              </div>
              <div>
                <h2 className="text-base font-bold text-[#111827]">
                  Election Day Officer Companion (Offline PWA)
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Runs 100% offline with browser-cached quantized ONNX embeddings
                  (<code>all-MiniLM-L6-v2</code>), English &amp; Nigerian Pidgin triage, and signed
                  160-character 2G SMS packets.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-[#EEF2EF] flex items-center justify-between text-xs gap-2">
              <span className="text-slate-500 font-mono text-[11px]">
                Code: PU-SIM00002-2027
              </span>
              <span className="font-semibold text-[#14532D] flex items-center gap-1 shrink-0 group-hover:translate-x-0.5 transition">
                Open Portal <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </Link>

          {/* 3. Unlisted Ward Support Desk */}
          <Link
            href="/dashboard"
            className="group bg-white hover:border-[#14532D] border border-[#E2E8E4] rounded-xl p-6 shadow-sm transition flex flex-col justify-between space-y-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                  <Radio className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-slate-100 text-slate-600">
                  Unlisted • /dashboard
                </span>
              </div>
              <div>
                <h2 className="text-base font-bold text-[#111827]">
                  Ward Support Desk (RATECH &amp; SPO)
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Verifies HMAC-SHA256 SMS alerts, enforces human-in-the-loop resolution (SMS reply
                  or site visit), and ranks Hard-to-Reach Priority Units via trained Logistic
                  Regression.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-[#EEF2EF] flex items-center justify-between text-xs">
              <span className="text-slate-500">Access: 1-Click Demo Ward Login</span>
              <span className="font-semibold text-[#14532D] flex items-center gap-1 group-hover:translate-x-0.5 transition">
                Open Portal <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </Link>

          {/* 4. Unlisted Operations Command Portal */}
          <Link
            href="/admin"
            className="group bg-white hover:border-[#14532D] border border-[#E2E8E4] rounded-xl p-6 shadow-sm transition flex flex-col justify-between space-y-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-slate-100 text-slate-600">
                  Unlisted • /admin
                </span>
              </div>
              <div>
                <h2 className="text-base font-bold text-[#111827]">
                  Operations Command Portal (National / State / LGA)
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Hierarchical State → LGA → Ward analytics, No-Network PU readiness tracking, live
                  guideline &amp; CSV uploads, anonymized public reach counts, and filtered audit
                  logs.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-[#EEF2EF] flex items-center justify-between text-xs gap-2">
              <span className="text-slate-500 font-mono text-[11px] truncate">
                admin@pupulse.demo / Admin2027!
              </span>
              <span className="font-semibold text-[#14532D] flex items-center gap-1 shrink-0 group-hover:translate-x-0.5 transition">
                Open Portal <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </Link>
        </section>

        {/* Compliance Highlights Bar */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="bg-white border border-[#E2E8E4] rounded-lg px-4 py-3 flex items-center gap-2.5">
            <Shield className="w-4 h-4 text-[#14532D] shrink-0" />
            <span className="text-slate-700 font-medium">
              Zero voter PII • 900 synthetic PUs only
            </span>
          </div>
          <div className="bg-white border border-[#E2E8E4] rounded-lg px-4 py-3 flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#14532D] shrink-0" />
            <span className="text-slate-700 font-medium">
              Human-in-the-loop required on all alerts
            </span>
          </div>
          <div className="bg-white border border-[#E2E8E4] rounded-lg px-4 py-3 flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-[#14532D] shrink-0" />
            <span className="text-slate-700 font-medium">
              Per-PU HMAC-SHA256 &amp; rate-limited auth
            </span>
          </div>
        </section>
      </div>

      {/* Non-Endorsement Footer */}
      <footer className="border-t border-[#E2E8E4] bg-white py-4 px-6 text-center text-[11px] text-slate-500">
        Independent prototype built for the <strong>#AI4Elections Hackathon (2026)</strong> using
        synthetic operational datasets and publicly available electoral guidelines. Not an official
        INEC portal and not approved for operational electoral deployment.
      </footer>
    </main>
  );
}