import Link from 'next/link';
import { Smartphone, LayoutDashboard, Activity } from 'lucide-react';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-xl w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 space-y-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
            #AI4Elections Hackathon • Track 2
          </span>
          <h1 className="text-2xl font-bold text-white mt-1">PU-PULSE</h1>
          <p className="text-sm text-slate-400 mt-1">
            Offline-First Polling Unit Copilot, 2G SMS Escalation Router & Ward Decision Support Dashboard.
          </p>
        </div>

        <div className="grid gap-3">
          <Link
            href="/field"
            className="flex items-center gap-3 bg-emerald-600 hover:bg-emerald-500 text-white p-4 rounded-xl transition"
          >
            <Smartphone className="w-5 h-5" />
            <div>
              <div className="font-semibold text-sm">Offline Field Copilot (Mobile PWA)</div>
              <div className="text-xs text-emerald-100">
                For PO / APOs: offline INEC guide, AI triage & 160-char HMAC 2G SMS
              </div>
            </div>
          </Link>

          <Link
            href="/dashboard"
            className="flex items-center gap-3 bg-slate-800 hover:bg-slate-700 text-white p-4 rounded-xl border border-slate-700 transition"
          >
            <LayoutDashboard className="w-5 h-5 text-emerald-400" />
            <div>
              <div className="font-semibold text-sm">SPO & RATECH Ward Command Dashboard</div>
              <div className="text-xs text-slate-400">
                SMS packet verifier, Track 2C Logistics Risk & Track 2D Anomaly Explainer
              </div>
            </div>
          </Link>

          <Link
            href="/v1/health"
            className="flex items-center gap-3 bg-slate-950 hover:bg-slate-800 text-slate-300 p-3 rounded-xl border border-slate-800 text-xs"
          >
            <Activity className="w-4 h-4 text-emerald-400" />
            API Health Check: GET /v1/health
          </Link>
        </div>

        <p className="text-[11px] text-slate-500 border-t border-slate-800 pt-4">
          Synthetic data prototype only. Not approved for operational electoral deployment. Zero voter PII collected.
        </p>
      </div>
    </main>
  );
}