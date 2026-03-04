"use client";
import { useState, useEffect, useCallback } from "react";

// ─── TYPES ───
interface Program {
  id: string;
  businessName: string;
  industry: string;
  rewardType: "discount" | "cash" | "gift" | "service";
  rewardValue: string;
  referrerReward: string;
  slug: string;
  createdAt: string;
  welcomeMessage: string;
  thankYouMessage: string;
}

interface Referral {
  id: string;
  programId: string;
  referrerName: string;
  referrerEmail: string;
  referrerCode: string;
  referredName: string;
  referredEmail: string;
  referredPhone: string;
  status: "pending" | "contacted" | "converted" | "rewarded";
  rewardIssued: boolean;
  createdAt: string;
  convertedAt: string | null;
  notes: string;
}

// ─── UTILS ───
function generateId() { return Math.random().toString(36).slice(2, 10); }
function generateCode() { return Math.random().toString(36).slice(2, 8).toUpperCase(); }
function generateSlug(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + generateId().slice(0, 4);
}

// ─── STORAGE ───
function loadPrograms(): Program[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem("rl_programs") || "[]"); } catch { return []; }
}
function savePrograms(p: Program[]) { localStorage.setItem("rl_programs", JSON.stringify(p)); }
function loadReferrals(): Referral[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem("rl_referrals") || "[]"); } catch { return []; }
}
function saveReferrals(r: Referral[]) { localStorage.setItem("rl_referrals", JSON.stringify(r)); }

// ─── INTELLIGENCE ENGINE ───
function computeIntelligence(program: Program, referrals: Referral[]) {
  const pr = referrals.filter(r => r.programId === program.id);
  const converted = pr.filter(r => r.status === "converted" || r.status === "rewarded");
  const pending = pr.filter(r => r.status === "pending");
  const contacted = pr.filter(r => r.status === "contacted");
  const rewarded = pr.filter(r => r.status === "rewarded");

  // Unique referrers
  const referrers = new Map<string, Referral[]>();
  pr.forEach(r => {
    const key = r.referrerEmail;
    if (!referrers.has(key)) referrers.set(key, []);
    referrers.get(key)!.push(r);
  });

  // Conversion rate
  const conversionRate = pr.length > 0 ? (converted.length / pr.length) * 100 : 0;

  // Viral coefficient: avg referrals per referrer that convert
  const viralCoeff = referrers.size > 0 ? converted.length / referrers.size : 0;

  // Top referrers
  const topReferrers = Array.from(referrers.entries())
    .map(([email, refs]) => ({
      name: refs[0].referrerName,
      email,
      total: refs.length,
      converted: refs.filter(r => r.status === "converted" || r.status === "rewarded").length,
    }))
    .sort((a, b) => b.converted - a.converted)
    .slice(0, 5);

  // Referral velocity (last 30 days vs prior 30)
  const now = Date.now();
  const last30 = pr.filter(r => now - new Date(r.createdAt).getTime() < 30 * 86400000).length;
  const prior30 = pr.filter(r => {
    const age = now - new Date(r.createdAt).getTime();
    return age >= 30 * 86400000 && age < 60 * 86400000;
  }).length;
  const velocityTrend = prior30 > 0 ? ((last30 - prior30) / prior30) * 100 : last30 > 0 ? 100 : 0;

  // Pipeline value estimate
  const avgClientValue = 500; // conservative estimate
  const pipelineValue = pending.length * avgClientValue * (conversionRate / 100 || 0.3);

  // Conversion funnel
  const funnel = {
    total: pr.length,
    pending: pending.length,
    contacted: contacted.length,
    converted: converted.length,
    rewarded: rewarded.length,
  };

  // Referrer engagement grade
  const activeReferrers = Array.from(referrers.values()).filter(refs =>
    refs.some(r => now - new Date(r.createdAt).getTime() < 60 * 86400000)
  ).length;
  const engagementRate = referrers.size > 0 ? (activeReferrers / referrers.size) * 100 : 0;
  const engagementGrade = engagementRate >= 80 ? "A" : engagementRate >= 60 ? "B" : engagementRate >= 40 ? "C" : engagementRate >= 20 ? "D" : "F";

  // Response time analysis (pending → contacted avg days)
  const responseGaps = pr
    .filter(r => r.status !== "pending" && r.convertedAt)
    .map(r => (new Date(r.convertedAt!).getTime() - new Date(r.createdAt).getTime()) / 86400000);
  const avgResponseDays = responseGaps.length > 0 ? responseGaps.reduce((a, b) => a + b, 0) / responseGaps.length : 0;

  return {
    totalReferrals: pr.length,
    conversionRate,
    viralCoeff,
    topReferrers,
    velocityTrend,
    last30,
    pipelineValue,
    funnel,
    engagementGrade,
    engagementRate,
    avgResponseDays,
    uniqueReferrers: referrers.size,
  };
}

// ─── COMPONENTS ───
function StatCard({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
      <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">{label}</div>
      <div className={`text-2xl font-bold ${color || "text-white"}`}>{value}</div>
      {sub && <div className="text-xs text-gray-500 mt-1">{sub}</div>}
    </div>
  );
}

function GradeChip({ grade }: { grade: string }) {
  const colors: Record<string, string> = {
    A: "bg-green-500/20 text-green-400",
    B: "bg-blue-500/20 text-blue-400",
    C: "bg-yellow-500/20 text-yellow-400",
    D: "bg-orange-500/20 text-orange-400",
    F: "bg-red-500/20 text-red-400",
  };
  return <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${colors[grade] || colors.F}`}>{grade}</span>;
}

// ─── MAIN APP ───
export default function Home() {
  const [view, setView] = useState<"landing" | "dashboard">("landing");
  const [programs, setPrograms] = useState<Program[]>([]);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [activeProgram, setActiveProgram] = useState<string | null>(null);
  const [showNewProgram, setShowNewProgram] = useState(false);
  const [showNewReferral, setShowNewReferral] = useState(false);
  const [tab, setTab] = useState<"overview" | "referrals" | "intelligence" | "share">("overview");

  useEffect(() => {
    setPrograms(loadPrograms());
    setReferrals(loadReferrals());
  }, []);

  const updatePrograms = useCallback((p: Program[]) => { setPrograms(p); savePrograms(p); }, []);
  const updateReferrals = useCallback((r: Referral[]) => { setReferrals(r); saveReferrals(r); }, []);

  const currentProgram = programs.find(p => p.id === activeProgram);
  const intel = currentProgram ? computeIntelligence(currentProgram, referrals) : null;

  // ─── LANDING PAGE ───
  if (view === "landing") {
    return (
      <div className="min-h-screen">
        {/* Hero */}
        <div className="max-w-5xl mx-auto px-6 pt-20 pb-16 text-center">
          <div className="inline-block px-4 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full text-emerald-400 text-sm mb-6">
            🔄 Automated Referral Programs
          </div>
          <h1 className="text-5xl md:text-6xl font-bold mb-6">
            Turn happy clients into your <span className="text-emerald-400">best salespeople</span>
          </h1>
          <p className="text-xl text-gray-400 mb-8 max-w-2xl mx-auto">
            Your best marketing channel is already walking out your door. Give them a reason to send friends — 
            and track every referral automatically. <strong className="text-white">$15/mo, not $49.</strong>
          </p>
          <div className="flex gap-4 justify-center mb-12">
            <button onClick={() => setView("dashboard")} className="px-8 py-3 bg-emerald-500 text-white rounded-lg font-semibold hover:bg-emerald-600 transition">
              Start Free →
            </button>
            <a href="#how" className="px-8 py-3 border border-gray-700 rounded-lg text-gray-300 hover:border-gray-500 transition">
              How It Works
            </a>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-6 max-w-lg mx-auto text-center">
            <div>
              <div className="text-3xl font-bold text-emerald-400">83%</div>
              <div className="text-xs text-gray-500">of clients willing to refer</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-emerald-400">4x</div>
              <div className="text-xs text-gray-500">higher conversion than ads</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-emerald-400">$0</div>
              <div className="text-xs text-gray-500">cost per lead</div>
            </div>
          </div>
        </div>

        {/* How it works */}
        <div id="how" className="max-w-5xl mx-auto px-6 py-16">
          <h2 className="text-3xl font-bold text-center mb-12">Three steps. Zero complexity.</h2>
          <div className="grid md:grid-cols-3 gap-8">
            {[
              { icon: "⚙️", title: "1. Set Up Your Program", desc: "Name your rewards — discounts, cash, free services. Takes 2 minutes." },
              { icon: "📤", title: "2. Share the Link", desc: "Each client gets a unique referral link. Share via email, text, or QR code." },
              { icon: "📊", title: "3. Watch Referrals Flow", desc: "Track who referred whom, conversion rates, viral coefficient, and pipeline value — all automatically." },
            ].map((s, i) => (
              <div key={i} className="bg-gray-900 border border-gray-800 rounded-xl p-6 text-center">
                <div className="text-4xl mb-4">{s.icon}</div>
                <h3 className="text-lg font-semibold mb-2">{s.title}</h3>
                <p className="text-gray-400 text-sm">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Intelligence preview */}
        <div className="max-w-5xl mx-auto px-6 py-16">
          <h2 className="text-3xl font-bold text-center mb-4">Not just tracking. <span className="text-emerald-400">Intelligence.</span></h2>
          <p className="text-gray-400 text-center mb-12 max-w-2xl mx-auto">
            Most referral tools just count. ReferralLoop tells you <strong className="text-white">who your best advocates are</strong>, 
            <strong className="text-white"> which referrals are going cold</strong>, and <strong className="text-white">how much revenue is in your pipeline</strong>.
          </p>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { label: "Viral Coefficient", desc: "Is each client bringing >1 new client? If k>1, you're growing exponentially." },
              { label: "Conversion Funnel", desc: "See exactly where referrals stall — pending, contacted, converted, rewarded." },
              { label: "Top Advocates", desc: "Your top 5 referrers ranked by conversions. These are your MVPs — reward them extra." },
              { label: "Referral Velocity", desc: "Are referrals accelerating or slowing? 30-day trend with % change." },
              { label: "Pipeline Value", desc: "Estimated revenue from pending referrals based on your conversion rate." },
              { label: "Engagement Grade", desc: "A-F score showing how actively your referrer base is participating." },
            ].map((f, i) => (
              <div key={i} className="bg-gray-900/50 border border-gray-800 rounded-lg p-4">
                <h4 className="font-semibold text-emerald-400 mb-1">{f.label}</h4>
                <p className="text-gray-500 text-sm">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Pricing */}
        <div className="max-w-5xl mx-auto px-6 py-16">
          <h2 className="text-3xl font-bold text-center mb-12">Simple pricing. No surprises.</h2>
          <div className="grid md:grid-cols-3 gap-6 max-w-3xl mx-auto">
            {[
              { name: "Free", price: "$0", features: ["1 program", "25 referrals/mo", "Basic tracking", "Referral page"], cta: "Start Free" },
              { name: "Pro", price: "$15", features: ["5 programs", "Unlimited referrals", "Full intelligence", "Custom branding", "CSV export", "Email notifications"], cta: "Start Pro", highlight: true },
              { name: "Agency", price: "$39", features: ["Unlimited programs", "White-label pages", "API access", "Team members", "Priority support", "Custom domains"], cta: "Start Agency" },
            ].map((tier, i) => (
              <div key={i} className={`rounded-xl p-6 ${tier.highlight ? "bg-emerald-500/10 border-2 border-emerald-500/40" : "bg-gray-900 border border-gray-800"}`}>
                {tier.highlight && <div className="text-emerald-400 text-xs font-bold uppercase mb-2">Most Popular</div>}
                <h3 className="text-xl font-bold">{tier.name}</h3>
                <div className="text-3xl font-bold mt-2 mb-1">{tier.price}<span className="text-sm text-gray-500 font-normal">/mo</span></div>
                <ul className="mt-4 space-y-2">
                  {tier.features.map((f, j) => <li key={j} className="text-sm text-gray-400">✓ {f}</li>)}
                </ul>
                <button onClick={() => setView("dashboard")} className={`mt-6 w-full py-2 rounded-lg font-semibold text-sm ${tier.highlight ? "bg-emerald-500 text-white hover:bg-emerald-600" : "bg-gray-800 text-gray-300 hover:bg-gray-700"} transition`}>
                  {tier.cta}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Competitor comparison */}
        <div className="max-w-3xl mx-auto px-6 py-16">
          <h2 className="text-2xl font-bold text-center mb-8">vs. the competition</h2>
          <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
            <div className="grid grid-cols-4 text-sm font-semibold border-b border-gray-800 p-3 bg-gray-900/50">
              <div>Feature</div><div className="text-emerald-400">ReferralLoop</div><div className="text-gray-500">ReferralCandy</div><div className="text-gray-500">Extole</div>
            </div>
            {[
              ["Price", "$15/mo", "$49/mo", "$1,000+/mo"],
              ["Referral Intelligence", "✅ 6 layers", "❌ Basic", "✅ Enterprise"],
              ["Custom Referral Pages", "✅", "✅", "✅"],
              ["Viral Coefficient", "✅", "❌", "✅"],
              ["Pipeline Value", "✅", "❌", "✅"],
              ["Small Biz Friendly", "✅", "⚠️", "❌"],
              ["Setup Time", "2 minutes", "30 minutes", "Weeks"],
            ].map(([feat, us, rc, ext], i) => (
              <div key={i} className={`grid grid-cols-4 text-sm p-3 ${i % 2 === 0 ? "bg-gray-900/30" : ""}`}>
                <div className="text-gray-400">{feat}</div>
                <div>{us}</div>
                <div className="text-gray-500">{rc}</div>
                <div className="text-gray-500">{ext}</div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="max-w-3xl mx-auto px-6 py-16 text-center">
          <h2 className="text-3xl font-bold mb-4">Your clients already love you.<br/>Give them a reason to <span className="text-emerald-400">share you.</span></h2>
          <p className="text-gray-400 mb-8">One referred client covers 2+ years of ReferralLoop.</p>
          <button onClick={() => setView("dashboard")} className="px-8 py-3 bg-emerald-500 text-white rounded-lg font-semibold hover:bg-emerald-600 transition">
            Start Free — No Card Required →
          </button>
        </div>

        <footer className="border-t border-gray-800 py-8 text-center text-gray-600 text-sm">
          © 2026 ReferralLoop. Built by <a href="https://henry-the-great.com" className="text-gray-500 hover:text-gray-400">Henry the Great</a> 🗿
        </footer>
      </div>
    );
  }

  // ─── DASHBOARD ───
  return (
    <div className="min-h-screen">
      {/* Top nav */}
      <div className="border-b border-gray-800 bg-gray-900/50 backdrop-blur">
        <div className="max-w-6xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => setView("landing")} className="text-lg font-bold text-emerald-400">🔄 ReferralLoop</button>
            {programs.length > 0 && (
              <select
                value={activeProgram || ""}
                onChange={e => { setActiveProgram(e.target.value); setTab("overview"); }}
                className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-1 text-sm"
              >
                <option value="">Select program</option>
                {programs.map(p => <option key={p.id} value={p.id}>{p.businessName}</option>)}
              </select>
            )}
          </div>
          <button onClick={() => setShowNewProgram(true)} className="px-4 py-1.5 bg-emerald-500 text-white rounded-lg text-sm font-semibold hover:bg-emerald-600">
            + New Program
          </button>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-8">
        {/* No programs yet */}
        {programs.length === 0 && !showNewProgram && (
          <div className="text-center py-20">
            <div className="text-6xl mb-4">🔄</div>
            <h2 className="text-2xl font-bold mb-2">Create your first referral program</h2>
            <p className="text-gray-400 mb-6">Set up rewards, get a shareable link, start tracking referrals automatically.</p>
            <button onClick={() => setShowNewProgram(true)} className="px-6 py-3 bg-emerald-500 text-white rounded-lg font-semibold hover:bg-emerald-600">
              + Create Program
            </button>
            <button
              onClick={() => {
                // Load sample data
                const sampleProg: Program = {
                  id: "sample1", businessName: "Bright Smile Dental", industry: "dental",
                  rewardType: "discount", rewardValue: "$50 off next cleaning", referrerReward: "$50 credit per referral",
                  slug: "bright-smile-dental-x8k2", createdAt: new Date(Date.now() - 45 * 86400000).toISOString(),
                  welcomeMessage: "Know someone who needs a great dentist? Refer them and you both get $50!",
                  thankYouMessage: "Thanks for the referral! We'll take great care of your friend.",
                };
                const sampleRefs: Referral[] = [
                  { id: "r1", programId: "sample1", referrerName: "Sarah Chen", referrerEmail: "sarah@example.com", referrerCode: "SARAH1", referredName: "Mike Johnson", referredEmail: "mike@example.com", referredPhone: "555-0101", status: "rewarded", rewardIssued: true, createdAt: new Date(Date.now() - 40 * 86400000).toISOString(), convertedAt: new Date(Date.now() - 35 * 86400000).toISOString(), notes: "Booked cleaning" },
                  { id: "r2", programId: "sample1", referrerName: "Sarah Chen", referrerEmail: "sarah@example.com", referrerCode: "SARAH1", referredName: "Lisa Park", referredEmail: "lisa@example.com", referredPhone: "555-0102", status: "converted", rewardIssued: false, createdAt: new Date(Date.now() - 30 * 86400000).toISOString(), convertedAt: new Date(Date.now() - 25 * 86400000).toISOString(), notes: "" },
                  { id: "r3", programId: "sample1", referrerName: "Sarah Chen", referrerEmail: "sarah@example.com", referrerCode: "SARAH1", referredName: "Tom Rivera", referredEmail: "tom@example.com", referredPhone: "555-0103", status: "contacted", rewardIssued: false, createdAt: new Date(Date.now() - 20 * 86400000).toISOString(), convertedAt: null, notes: "Called, scheduling" },
                  { id: "r4", programId: "sample1", referrerName: "James Wu", referrerEmail: "james@example.com", referrerCode: "JAMES1", referredName: "Ana Martinez", referredEmail: "ana@example.com", referredPhone: "555-0104", status: "rewarded", rewardIssued: true, createdAt: new Date(Date.now() - 28 * 86400000).toISOString(), convertedAt: new Date(Date.now() - 22 * 86400000).toISOString(), notes: "Full family" },
                  { id: "r5", programId: "sample1", referrerName: "James Wu", referrerEmail: "james@example.com", referrerCode: "JAMES1", referredName: "Pat O'Brien", referredEmail: "pat@example.com", referredPhone: "555-0105", status: "pending", rewardIssued: false, createdAt: new Date(Date.now() - 5 * 86400000).toISOString(), convertedAt: null, notes: "" },
                  { id: "r6", programId: "sample1", referrerName: "Priya Patel", referrerEmail: "priya@example.com", referrerCode: "PRIYA1", referredName: "David Kim", referredEmail: "david@example.com", referredPhone: "555-0106", status: "converted", rewardIssued: false, createdAt: new Date(Date.now() - 15 * 86400000).toISOString(), convertedAt: new Date(Date.now() - 10 * 86400000).toISOString(), notes: "" },
                  { id: "r7", programId: "sample1", referrerName: "Priya Patel", referrerEmail: "priya@example.com", referrerCode: "PRIYA1", referredName: "Rachel Green", referredEmail: "rachel@example.com", referredPhone: "555-0107", status: "pending", rewardIssued: false, createdAt: new Date(Date.now() - 3 * 86400000).toISOString(), convertedAt: null, notes: "" },
                  { id: "r8", programId: "sample1", referrerName: "Marcus Lee", referrerEmail: "marcus@example.com", referrerCode: "MARC1", referredName: "Jen Taylor", referredEmail: "jen@example.com", referredPhone: "555-0108", status: "contacted", rewardIssued: false, createdAt: new Date(Date.now() - 8 * 86400000).toISOString(), convertedAt: null, notes: "Left voicemail" },
                  { id: "r9", programId: "sample1", referrerName: "Emily Davis", referrerEmail: "emily@example.com", referrerCode: "EMILY1", referredName: "Chris Wong", referredEmail: "chris@example.com", referredPhone: "555-0109", status: "pending", rewardIssued: false, createdAt: new Date(Date.now() - 1 * 86400000).toISOString(), convertedAt: null, notes: "" },
                ].map(r => ({ ...r, status: r.status as Referral["status"] }));
                updatePrograms([sampleProg]);
                updateReferrals(sampleRefs);
                setActiveProgram("sample1");
              }}
              className="ml-4 px-6 py-3 border border-gray-700 rounded-lg text-gray-300 hover:border-gray-500 transition"
            >
              Load Sample Data
            </button>
          </div>
        )}

        {/* New Program Modal */}
        {showNewProgram && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
            <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 w-full max-w-lg">
              <h3 className="text-lg font-bold mb-4">Create Referral Program</h3>
              <form onSubmit={e => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const prog: Program = {
                  id: generateId(), businessName: fd.get("name") as string, industry: fd.get("industry") as string,
                  rewardType: fd.get("rewardType") as Program["rewardType"], rewardValue: fd.get("rewardValue") as string,
                  referrerReward: fd.get("referrerReward") as string, slug: generateSlug(fd.get("name") as string),
                  createdAt: new Date().toISOString(),
                  welcomeMessage: fd.get("welcome") as string || "Refer a friend and earn rewards!",
                  thankYouMessage: fd.get("thanks") as string || "Thanks for the referral!",
                };
                updatePrograms([...programs, prog]);
                setActiveProgram(prog.id);
                setShowNewProgram(false);
              }}>
                <div className="space-y-3">
                  <div>
                    <label className="text-sm text-gray-400">Business Name*</label>
                    <input name="name" required className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm mt-1" placeholder="Bright Smile Dental" />
                  </div>
                  <div>
                    <label className="text-sm text-gray-400">Industry</label>
                    <select name="industry" className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm mt-1">
                      {["dental","legal","accounting","financial","real-estate","fitness","salon","medical","consulting","other"].map(i => <option key={i} value={i}>{i.charAt(0).toUpperCase() + i.slice(1).replace("-"," ")}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm text-gray-400">Reward Type</label>
                      <select name="rewardType" className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm mt-1">
                        <option value="discount">Discount</option>
                        <option value="cash">Cash/Credit</option>
                        <option value="gift">Gift Card</option>
                        <option value="service">Free Service</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-sm text-gray-400">New Client Reward*</label>
                      <input name="rewardValue" required className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm mt-1" placeholder="$50 off first visit" />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm text-gray-400">Referrer Reward*</label>
                    <input name="referrerReward" required className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm mt-1" placeholder="$50 credit per successful referral" />
                  </div>
                  <div>
                    <label className="text-sm text-gray-400">Welcome Message</label>
                    <textarea name="welcome" rows={2} className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm mt-1" placeholder="Know someone who needs us? Refer them and you both get rewarded!" />
                  </div>
                </div>
                <div className="flex gap-3 mt-6">
                  <button type="submit" className="px-4 py-2 bg-emerald-500 text-white rounded-lg text-sm font-semibold hover:bg-emerald-600">Create Program</button>
                  <button type="button" onClick={() => setShowNewProgram(false)} className="px-4 py-2 bg-gray-800 text-gray-300 rounded-lg text-sm">Cancel</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Active Program Dashboard */}
        {currentProgram && intel && (
          <>
            {/* Tabs */}
            <div className="flex gap-1 bg-gray-900 rounded-lg p-1 mb-6 w-fit">
              {(["overview", "referrals", "intelligence", "share"] as const).map(t => (
                <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 rounded-lg text-sm font-medium transition ${tab === t ? "bg-emerald-500 text-white" : "text-gray-400 hover:text-white"}`}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>

            {/* Overview */}
            {tab === "overview" && (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                  <StatCard label="Total Referrals" value={intel.totalReferrals.toString()} sub={`${intel.uniqueReferrers} unique referrers`} />
                  <StatCard label="Conversion Rate" value={`${intel.conversionRate.toFixed(1)}%`} color={intel.conversionRate >= 50 ? "text-emerald-400" : intel.conversionRate >= 25 ? "text-yellow-400" : "text-red-400"} />
                  <StatCard label="Viral Coefficient" value={intel.viralCoeff.toFixed(2)} sub={intel.viralCoeff >= 1 ? "🚀 Exponential growth!" : "Below viral threshold"} color={intel.viralCoeff >= 1 ? "text-emerald-400" : "text-yellow-400"} />
                  <StatCard label="Pipeline Value" value={`$${intel.pipelineValue.toFixed(0)}`} sub="Estimated from pending" color="text-emerald-400" />
                </div>

                {/* Funnel */}
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 mb-6">
                  <h3 className="font-semibold mb-4">Conversion Funnel</h3>
                  <div className="flex items-end gap-2 h-32">
                    {(["total", "pending", "contacted", "converted", "rewarded"] as const).map(stage => {
                      const val = intel.funnel[stage];
                      const max = Math.max(intel.funnel.total, 1);
                      const pct = (val / max) * 100;
                      const colors: Record<string, string> = { total: "bg-gray-600", pending: "bg-yellow-500", contacted: "bg-blue-500", converted: "bg-emerald-500", rewarded: "bg-purple-500" };
                      return (
                        <div key={stage} className="flex-1 flex flex-col items-center gap-1">
                          <span className="text-xs font-bold">{val}</span>
                          <div className={`w-full rounded-t-lg ${colors[stage]}`} style={{ height: `${Math.max(pct, 5)}%` }} />
                          <span className="text-xs text-gray-500 capitalize">{stage}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Recent referrals */}
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-semibold">Recent Referrals</h3>
                    <button onClick={() => setTab("referrals")} className="text-emerald-400 text-sm hover:underline">View All →</button>
                  </div>
                  {referrals.filter(r => r.programId === currentProgram.id).slice(-5).reverse().map(r => (
                    <div key={r.id} className="flex items-center justify-between py-2 border-b border-gray-800 last:border-0">
                      <div>
                        <span className="font-medium">{r.referredName}</span>
                        <span className="text-gray-500 text-sm ml-2">via {r.referrerName}</span>
                      </div>
                      <span className={`text-xs px-2 py-1 rounded-full ${
                        r.status === "rewarded" ? "bg-purple-500/20 text-purple-400" :
                        r.status === "converted" ? "bg-emerald-500/20 text-emerald-400" :
                        r.status === "contacted" ? "bg-blue-500/20 text-blue-400" :
                        "bg-yellow-500/20 text-yellow-400"
                      }`}>{r.status}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* Referrals tab */}
            {tab === "referrals" && (
              <>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold">All Referrals</h3>
                  <button onClick={() => setShowNewReferral(true)} className="px-4 py-2 bg-emerald-500 text-white rounded-lg text-sm font-semibold hover:bg-emerald-600">
                    + Log Referral
                  </button>
                </div>

                {showNewReferral && (
                  <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 mb-6">
                    <h4 className="font-semibold mb-3">Log New Referral</h4>
                    <form onSubmit={e => {
                      e.preventDefault();
                      const fd = new FormData(e.currentTarget);
                      const ref: Referral = {
                        id: generateId(), programId: currentProgram.id,
                        referrerName: fd.get("referrerName") as string, referrerEmail: fd.get("referrerEmail") as string,
                        referrerCode: generateCode(),
                        referredName: fd.get("referredName") as string, referredEmail: fd.get("referredEmail") as string,
                        referredPhone: fd.get("referredPhone") as string,
                        status: "pending", rewardIssued: false, createdAt: new Date().toISOString(), convertedAt: null, notes: "",
                      };
                      updateReferrals([...referrals, ref]);
                      setShowNewReferral(false);
                    }}>
                      <div className="grid md:grid-cols-2 gap-3">
                        <input name="referrerName" required placeholder="Referrer Name" className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm" />
                        <input name="referrerEmail" required type="email" placeholder="Referrer Email" className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm" />
                        <input name="referredName" required placeholder="Referred Person Name" className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm" />
                        <input name="referredEmail" required type="email" placeholder="Referred Email" className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm" />
                        <input name="referredPhone" placeholder="Referred Phone" className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm" />
                      </div>
                      <div className="flex gap-3 mt-4">
                        <button type="submit" className="px-4 py-2 bg-emerald-500 text-white rounded-lg text-sm font-semibold">Log Referral</button>
                        <button type="button" onClick={() => setShowNewReferral(false)} className="px-4 py-2 bg-gray-800 text-gray-300 rounded-lg text-sm">Cancel</button>
                      </div>
                    </form>
                  </div>
                )}

                <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
                  <div className="grid grid-cols-5 text-xs font-semibold text-gray-500 p-3 border-b border-gray-800 uppercase tracking-wide">
                    <div>Referred</div><div>Referrer</div><div>Date</div><div>Status</div><div>Actions</div>
                  </div>
                  {referrals.filter(r => r.programId === currentProgram.id).reverse().map(r => (
                    <div key={r.id} className="grid grid-cols-5 text-sm p-3 border-b border-gray-800/50 items-center">
                      <div>
                        <div className="font-medium">{r.referredName}</div>
                        <div className="text-xs text-gray-500">{r.referredEmail}</div>
                      </div>
                      <div className="text-gray-400">{r.referrerName}</div>
                      <div className="text-gray-500">{new Date(r.createdAt).toLocaleDateString()}</div>
                      <div>
                        <span className={`text-xs px-2 py-1 rounded-full ${
                          r.status === "rewarded" ? "bg-purple-500/20 text-purple-400" :
                          r.status === "converted" ? "bg-emerald-500/20 text-emerald-400" :
                          r.status === "contacted" ? "bg-blue-500/20 text-blue-400" :
                          "bg-yellow-500/20 text-yellow-400"
                        }`}>{r.status}</span>
                      </div>
                      <div className="flex gap-1">
                        {r.status === "pending" && (
                          <button onClick={() => {
                            updateReferrals(referrals.map(x => x.id === r.id ? { ...x, status: "contacted" } : x));
                          }} className="text-xs px-2 py-1 bg-blue-500/20 text-blue-400 rounded hover:bg-blue-500/30">Contact</button>
                        )}
                        {r.status === "contacted" && (
                          <button onClick={() => {
                            updateReferrals(referrals.map(x => x.id === r.id ? { ...x, status: "converted", convertedAt: new Date().toISOString() } : x));
                          }} className="text-xs px-2 py-1 bg-emerald-500/20 text-emerald-400 rounded hover:bg-emerald-500/30">Convert</button>
                        )}
                        {r.status === "converted" && (
                          <button onClick={() => {
                            updateReferrals(referrals.map(x => x.id === r.id ? { ...x, status: "rewarded", rewardIssued: true } : x));
                          }} className="text-xs px-2 py-1 bg-purple-500/20 text-purple-400 rounded hover:bg-purple-500/30">Reward</button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* Intelligence tab */}
            {tab === "intelligence" && (
              <>
                <h3 className="text-lg font-bold mb-4">Referral Intelligence</h3>
                <div className="grid md:grid-cols-3 gap-4 mb-6">
                  <StatCard label="Viral Coefficient (k)" value={intel.viralCoeff.toFixed(2)} sub={intel.viralCoeff >= 1 ? "Each client brings >1 new client!" : `Need ${(1 - intel.viralCoeff).toFixed(2)} more to go viral`} color={intel.viralCoeff >= 1 ? "text-emerald-400" : "text-yellow-400"} />
                  <StatCard label="30-Day Velocity" value={`${intel.last30} referrals`} sub={`${intel.velocityTrend >= 0 ? "↑" : "↓"} ${Math.abs(intel.velocityTrend).toFixed(0)}% vs prior 30d`} color={intel.velocityTrend >= 0 ? "text-emerald-400" : "text-red-400"} />
                  <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
                    <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Engagement Grade</div>
                    <div className="flex items-center gap-2">
                      <GradeChip grade={intel.engagementGrade} />
                      <span className="text-sm text-gray-400">{intel.engagementRate.toFixed(0)}% of referrers active</span>
                    </div>
                  </div>
                </div>

                {/* Top Advocates */}
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 mb-6">
                  <h4 className="font-semibold mb-4">🏆 Top Advocates</h4>
                  <div className="space-y-3">
                    {intel.topReferrers.map((tr, i) => (
                      <div key={i} className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className="text-lg font-bold text-gray-600 w-6">{i + 1}</span>
                          <div>
                            <div className="font-medium">{tr.name}</div>
                            <div className="text-xs text-gray-500">{tr.email}</div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm"><span className="text-emerald-400 font-bold">{tr.converted}</span> converted</div>
                          <div className="text-xs text-gray-500">{tr.total} total referrals</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recommendations */}
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 mb-6">
                  <h4 className="font-semibold mb-4">💡 Recommendations</h4>
                  <div className="space-y-3">
                    {intel.conversionRate < 30 && (
                      <div className="flex gap-3 items-start">
                        <span className="text-red-400">⚠️</span>
                        <div>
                          <div className="font-medium text-sm">Low conversion rate ({intel.conversionRate.toFixed(0)}%)</div>
                          <div className="text-xs text-gray-500">Follow up with pending referrals faster. Studies show 78% of referrals convert if contacted within 24 hours.</div>
                        </div>
                      </div>
                    )}
                    {intel.avgResponseDays > 3 && (
                      <div className="flex gap-3 items-start">
                        <span className="text-yellow-400">⏰</span>
                        <div>
                          <div className="font-medium text-sm">Slow response time ({intel.avgResponseDays.toFixed(1)} days avg)</div>
                          <div className="text-xs text-gray-500">Referrals go cold fast. Aim for same-day contact. Set up email notifications for instant alerts.</div>
                        </div>
                      </div>
                    )}
                    {intel.topReferrers.length > 0 && intel.topReferrers[0].converted >= 2 && (
                      <div className="flex gap-3 items-start">
                        <span className="text-emerald-400">🌟</span>
                        <div>
                          <div className="font-medium text-sm">Super advocate: {intel.topReferrers[0].name}</div>
                          <div className="text-xs text-gray-500">Has {intel.topReferrers[0].converted} converted referrals. Consider a bonus reward or VIP treatment — they&apos;re your most valuable marketing channel.</div>
                        </div>
                      </div>
                    )}
                    {intel.viralCoeff < 1 && (
                      <div className="flex gap-3 items-start">
                        <span className="text-blue-400">📈</span>
                        <div>
                          <div className="font-medium text-sm">Below viral threshold (k={intel.viralCoeff.toFixed(2)})</div>
                          <div className="text-xs text-gray-500">Each referrer brings {intel.viralCoeff.toFixed(1)} converts on average. To go viral (k≥1), increase your reward or make sharing easier.</div>
                        </div>
                      </div>
                    )}
                    {intel.funnel.pending > 2 && (
                      <div className="flex gap-3 items-start">
                        <span className="text-yellow-400">📋</span>
                        <div>
                          <div className="font-medium text-sm">{intel.funnel.pending} pending referrals need attention</div>
                          <div className="text-xs text-gray-500">Estimated pipeline value: ${intel.pipelineValue.toFixed(0)}. Don&apos;t let these go cold.</div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Download Report */}
                <button
                  onClick={() => {
                    const lines = [
                      `REFERRAL INTELLIGENCE REPORT`,
                      `Program: ${currentProgram.businessName}`,
                      `Generated: ${new Date().toLocaleDateString()}`,
                      ``,
                      `═══════════════════════════════════════`,
                      `SUMMARY`,
                      `  Total Referrals: ${intel.totalReferrals}`,
                      `  Unique Referrers: ${intel.uniqueReferrers}`,
                      `  Conversion Rate: ${intel.conversionRate.toFixed(1)}%`,
                      `  Viral Coefficient: ${intel.viralCoeff.toFixed(2)}`,
                      `  Pipeline Value: $${intel.pipelineValue.toFixed(0)}`,
                      `  Engagement Grade: ${intel.engagementGrade}`,
                      `  Avg Response Time: ${intel.avgResponseDays.toFixed(1)} days`,
                      ``,
                      `═══════════════════════════════════════`,
                      `CONVERSION FUNNEL`,
                      `  Total → ${intel.funnel.total}`,
                      `  Pending → ${intel.funnel.pending}`,
                      `  Contacted → ${intel.funnel.contacted}`,
                      `  Converted → ${intel.funnel.converted}`,
                      `  Rewarded → ${intel.funnel.rewarded}`,
                      ``,
                      `═══════════════════════════════════════`,
                      `TOP ADVOCATES`,
                      ...intel.topReferrers.map((tr, i) => `  ${i + 1}. ${tr.name} — ${tr.converted} converted (${tr.total} total)`),
                      ``,
                      `═══════════════════════════════════════`,
                      `REFERRAL DETAIL`,
                      ...referrals.filter(r => r.programId === currentProgram.id).map(r =>
                        `  ${r.referredName} (${r.referredEmail}) — via ${r.referrerName} — ${r.status} — ${new Date(r.createdAt).toLocaleDateString()}`
                      ),
                    ];
                    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url; a.download = `referral-report-${currentProgram.slug}.txt`; a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="px-6 py-3 bg-emerald-500 text-white rounded-lg font-semibold hover:bg-emerald-600 transition"
                >
                  📥 Download Intelligence Report
                </button>
              </>
            )}

            {/* Share tab */}
            {tab === "share" && (
              <>
                <h3 className="text-lg font-bold mb-4">Share Your Referral Program</h3>
                <div className="space-y-6">
                  {/* Referral link */}
                  <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
                    <h4 className="font-semibold mb-2">📎 Public Referral Page</h4>
                    <p className="text-sm text-gray-400 mb-3">Share this link with clients. They can submit referrals directly.</p>
                    <div className="flex gap-2">
                      <input readOnly value={`${typeof window !== "undefined" ? window.location.origin : ""}/r/${currentProgram.slug}`} className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm" />
                      <button onClick={() => navigator.clipboard.writeText(`${window.location.origin}/r/${currentProgram.slug}`)} className="px-4 py-2 bg-emerald-500 text-white rounded-lg text-sm font-semibold">Copy</button>
                    </div>
                  </div>

                  {/* Email template */}
                  <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
                    <h4 className="font-semibold mb-2">📧 Email Template</h4>
                    <p className="text-sm text-gray-400 mb-3">Copy and send to your existing clients.</p>
                    <textarea readOnly rows={8} className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm" value={`Hi [Client Name],

Thank you for being a valued ${currentProgram.businessName} client! 

We've launched a referral program: when you refer a friend, they get ${currentProgram.rewardValue} and you get ${currentProgram.referrerReward}.

Just share this link with anyone who might benefit from our services:
${typeof window !== "undefined" ? window.location.origin : ""}/r/${currentProgram.slug}

Thank you for your trust!
— ${currentProgram.businessName}`} />
                    <button onClick={() => {
                      const text = `Hi [Client Name],\n\nThank you for being a valued ${currentProgram.businessName} client!\n\nWe've launched a referral program: when you refer a friend, they get ${currentProgram.rewardValue} and you get ${currentProgram.referrerReward}.\n\nJust share this link:\n${window.location.origin}/r/${currentProgram.slug}\n\nThank you!\n— ${currentProgram.businessName}`;
                      navigator.clipboard.writeText(text);
                    }} className="mt-3 px-4 py-2 bg-gray-800 text-gray-300 rounded-lg text-sm hover:bg-gray-700">Copy Template</button>
                  </div>

                  {/* SMS template */}
                  <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
                    <h4 className="font-semibold mb-2">📱 SMS Template</h4>
                    <textarea readOnly rows={3} className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm" value={`Hi! ${currentProgram.businessName} here. Know someone who'd love us? Refer them & you both get rewarded! ${currentProgram.referrerReward}. Share: ${typeof window !== "undefined" ? window.location.origin : ""}/r/${currentProgram.slug}`} />
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
