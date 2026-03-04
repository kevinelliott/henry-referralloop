"use client";
import { useState, useEffect } from "react";
import { useParams } from "next/navigation";

interface Program {
  id: string; businessName: string; rewardValue: string; referrerReward: string; slug: string; welcomeMessage: string; thankYouMessage: string;
}

export default function ReferralPage() {
  const params = useParams();
  const slug = params.code as string;
  const [program, setProgram] = useState<Program | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    try {
      const progs = JSON.parse(localStorage.getItem("rl_programs") || "[]") as Program[];
      const found = progs.find(p => p.slug === slug);
      if (found) setProgram(found); else setNotFound(true);
    } catch { setNotFound(true); }
  }, [slug]);

  if (notFound) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <div className="text-6xl mb-4">🔍</div>
        <h1 className="text-2xl font-bold mb-2">Program not found</h1>
        <p className="text-gray-400">This referral link may have expired.</p>
      </div>
    </div>
  );

  if (!program) return <div className="min-h-screen flex items-center justify-center"><div className="text-gray-500">Loading...</div></div>;

  if (submitted) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center max-w-md">
        <div className="text-6xl mb-4">🎉</div>
        <h1 className="text-2xl font-bold mb-2">Referral submitted!</h1>
        <p className="text-gray-400">{program.thankYouMessage || "Thanks for the referral! We'll be in touch soon."}</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold mb-2">{program.businessName}</h1>
          <p className="text-gray-400">{program.welcomeMessage}</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-3">
              <div className="text-xs text-emerald-400 uppercase">Your friend gets</div>
              <div className="font-semibold text-emerald-300">{program.rewardValue}</div>
            </div>
            <div className="bg-purple-500/10 border border-purple-500/20 rounded-lg p-3">
              <div className="text-xs text-purple-400 uppercase">You get</div>
              <div className="font-semibold text-purple-300">{program.referrerReward}</div>
            </div>
          </div>
        </div>

        <form
          className="bg-gray-900 border border-gray-800 rounded-xl p-6"
          onSubmit={e => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            try {
              const refs = JSON.parse(localStorage.getItem("rl_referrals") || "[]");
              refs.push({
                id: Math.random().toString(36).slice(2, 10),
                programId: program.id,
                referrerName: fd.get("referrerName"),
                referrerEmail: fd.get("referrerEmail"),
                referrerCode: (fd.get("referrerName") as string).split(" ")[0].toUpperCase().slice(0, 4) + Math.random().toString(36).slice(2, 4).toUpperCase(),
                referredName: fd.get("referredName"),
                referredEmail: fd.get("referredEmail"),
                referredPhone: fd.get("referredPhone") || "",
                status: "pending",
                rewardIssued: false,
                createdAt: new Date().toISOString(),
                convertedAt: null,
                notes: fd.get("notes") || "",
              });
              localStorage.setItem("rl_referrals", JSON.stringify(refs));
            } catch {}
            setSubmitted(true);
          }}
        >
          <h3 className="font-semibold mb-4">Refer a Friend</h3>
          <div className="space-y-3">
            <div>
              <label className="text-sm text-gray-400">Your Name*</label>
              <input name="referrerName" required className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm mt-1" placeholder="Your name" />
            </div>
            <div>
              <label className="text-sm text-gray-400">Your Email*</label>
              <input name="referrerEmail" required type="email" className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm mt-1" placeholder="your@email.com" />
            </div>
            <hr className="border-gray-800" />
            <div>
              <label className="text-sm text-gray-400">Friend&apos;s Name*</label>
              <input name="referredName" required className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm mt-1" placeholder="Friend's name" />
            </div>
            <div>
              <label className="text-sm text-gray-400">Friend&apos;s Email*</label>
              <input name="referredEmail" required type="email" className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm mt-1" placeholder="friend@email.com" />
            </div>
            <div>
              <label className="text-sm text-gray-400">Friend&apos;s Phone</label>
              <input name="referredPhone" className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm mt-1" placeholder="Optional" />
            </div>
            <div>
              <label className="text-sm text-gray-400">Anything we should know?</label>
              <textarea name="notes" rows={2} className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm mt-1" placeholder="Optional notes" />
            </div>
          </div>
          <button type="submit" className="w-full mt-6 py-3 bg-emerald-500 text-white rounded-lg font-semibold hover:bg-emerald-600 transition">
            Submit Referral →
          </button>
        </form>

        <p className="text-center text-xs text-gray-600 mt-6">Powered by <a href="/" className="text-gray-500 hover:text-gray-400">ReferralLoop</a></p>
      </div>
    </div>
  );
}
