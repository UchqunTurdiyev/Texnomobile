"use client";

import { useState } from "react";

// Bazasiz, qo'lda "Purchase" (haqiqiy sotuv) eventini Meta CAPI'ga yuborish uchun
// oddiy, parol bilan himoyalangan sahifa. To'liq CRM emas — faqat shu bitta funksiya.
export default function PurchasePage() {
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+998 ");
  const [value, setValue] = useState("");
  const [currency, setCurrency] = useState("UZS");

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const canSubmit =
    password.trim().length > 0 &&
    phone.replace(/\D/g, "").length >= 7 &&
    Number(value) > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    if (!canSubmit) {
      setMessage({ type: "error", text: "Iltimos, telefon, summa va parolni to'g'ri kiriting." });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          value: Number(value),
          currency,
          password,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || data?.ok === false) {
        throw new Error(
          typeof data?.error === "string" ? data.error : "Yuborishda xatolik yuz berdi."
        );
      }

      setMessage({ type: "ok", text: "Purchase eventi Meta'ga muvaffaqiyatli yuborildi." });
      setName("");
      setPhone("+998 ");
      setValue("");
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Noma'lum xatolik yuz berdi.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-white flex flex-col items-center p-4 justify-center">
      <div className="w-full max-w-md bg-[#1a1a1a] p-6 rounded-2xl border border-gray-800 shadow-xl">
        <h1 className="text-xl font-bold text-[#ffce00] mb-1">Purchase yuborish</h1>
        <p className="text-gray-400 text-sm mb-6">
          Haqiqiy sotuv bo&apos;lganda, Meta CAPI&apos;ga qo&apos;lda &quot;Purchase&quot; eventini
          yuborish uchun.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm mb-1 text-gray-400">Mijoz ismi (ixtiyoriy)</label>
            <input
              type="text"
              className="w-full p-3 rounded-lg bg-[#252525] border border-gray-700 focus:border-[#ffce00] outline-none transition"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-sm mb-1 text-gray-400">Telefon raqam</label>
            <input
              required
              type="tel"
              className="w-full p-3 rounded-lg bg-[#252525] border border-gray-700 focus:border-[#ffce00] outline-none transition"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
            />
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <label className="block text-sm mb-1 text-gray-400">Summa</label>
              <input
                required
                type="number"
                min="1"
                className="w-full p-3 rounded-lg bg-[#252525] border border-gray-700 focus:border-[#ffce00] outline-none transition"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                inputMode="numeric"
              />
            </div>
            <div className="w-28">
              <label className="block text-sm mb-1 text-gray-400">Valyuta</label>
              <input
                type="text"
                className="w-full p-3 rounded-lg bg-[#252525] border border-gray-700 focus:border-[#ffce00] outline-none transition"
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              />
            </div>
          </div>

          <div>
            <label className="block text-sm mb-1 text-gray-400">Parol</label>
            <input
              required
              type="password"
              className="w-full p-3 rounded-lg bg-[#252525] border border-gray-700 focus:border-[#ffce00] outline-none transition"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>

          {message && (
            <div
              className={`rounded-lg p-3 text-sm border text-center ${
                message.type === "ok"
                  ? "bg-green-500/10 text-green-400 border-green-500/20"
                  : "bg-red-500/10 text-red-400 border-red-500/20"
              }`}
            >
              {message.text}
            </div>
          )}

          <button
            disabled={loading || !canSubmit}
            type="submit"
            className="w-full bg-[#ffce00] text-black font-bold py-4 rounded-xl mt-2 hover:bg-[#e6b800] active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {loading ? "YUBORILMOQDA..." : "PURCHASE YUBORISH"}
          </button>
        </form>
      </div>
    </main>
  );
}
