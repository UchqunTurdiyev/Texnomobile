import { NextResponse } from "next/server";
import crypto from "crypto";
import { extractRequestSignals, sendMetaEvent } from "@/lib/meta-capi";

// Next.js'ga bu route'ni hech qachon keshlamaslikni buyuramiz
export const dynamic = "force-dynamic";

function clean(s: unknown): string {
  return typeof s === "string" ? s.trim() : "";
}

function normalizePhone(v: string): string {
  return v.replace(/\s+/g, " ").trim();
}

function isValidPhone(v: string): boolean {
  return /^\+?\d[\d\s()-]{7,}$/.test(v);
}

function escapeHtml(input: string | undefined | null): string {
  if (!input) return "";
  return input
    .toString()
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

type LeadPayload = {
  fullName: string;
  phone: string;
  location: string;
  age: number;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  utm_term: string;
};

async function sendToTelegram(payload: LeadPayload) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatIdRaw = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!token || !chatIdRaw) {
    console.error("TELEGRAM_BOT_TOKEN yoki TELEGRAM_CHAT_ID .env da yo'q");
    return;
  }

  const chat_id = Number.isFinite(Number(chatIdRaw)) ? Number(chatIdRaw) : chatIdRaw;

  const text =
    `<b>🚀 TexnoBoost — yangi ariza</b>\n\n` +
    `<b>Ism Familya:</b> ${escapeHtml(payload.fullName)}\n` +
    `<b>Tel:</b> ${escapeHtml(payload.phone)}\n` +
    `<b>Manzil:</b> ${escapeHtml(payload.location || "Ko'rsatilmagan")}\n` +
    `<b>Yosh:</b> ${escapeHtml(payload.age?.toString() || "Ko'rsatilmagan")}\n\n` +
    `<b>🌐 Marketing (UTM):</b>\n` +
    `<b>Manba (Source):</b> ${escapeHtml(payload.utm_source || "direct")}\n` +
    `<b>Tur (Medium):</b> ${escapeHtml(payload.utm_medium || "-")}\n` +
    `<b>Kampaniya:</b> ${escapeHtml(payload.utm_campaign || "-")}\n` +
    `<b>Kontent:</b> ${escapeHtml(payload.utm_content || "-")}\n` +
    `<b>Kalit so'z:</b> ${escapeHtml(payload.utm_term || "-")}`;

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
  });

  if (!res.ok) {
    console.error("Telegram API xatosi:", res.status, await res.text().catch(() => ""));
  }
}

// Meta Conversions API'ga "Lead" eventini yuborish (forma yuborilgan zahoti).
// Brauzerdagi Pixel bilan bir xil eventId orqali dublikat aniqlanadi;
// _fbp/_fbc/IP/User-Agent esa match sifatini (EMQ) oshiradi.
async function sendMetaLead(
  payload: LeadPayload,
  eventId: string,
  requestSignals: ReturnType<typeof extractRequestSignals>,
  eventSourceUrl?: string
) {
  const [firstName, ...rest] = payload.fullName.split(/\s+/).filter(Boolean);

  await sendMetaEvent({
    eventName: "Lead",
    eventId,
    eventSourceUrl,
    actionSource: "website",
    requestSignals,
    userData: {
      phone: payload.phone,
      firstName: firstName || undefined,
      lastName: rest.length ? rest.join(" ") : undefined,
    },
    customData: {
      content_name: "TexnoBoost ariza",
      utm_source: payload.utm_source || "",
      utm_medium: payload.utm_medium || "",
      utm_campaign: payload.utm_campaign || "",
    },
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const fullName = clean(body.fullName);
    const phone = normalizePhone(clean(body.phone));
    const location = clean(body.location);
    const age = Number(body.age);

    // Validatsiya
    if (fullName.length < 2)
      return NextResponse.json({ ok: false, error: "Ism Familya noto'g'ri" }, { status: 400 });
    if (!isValidPhone(phone))
      return NextResponse.json({ ok: false, error: "Telefon raqam noto'g'ri" }, { status: 400 });

    // UTM ma'lumotlarini olish va tozalash
    const payload: LeadPayload = {
      fullName,
      phone,
      location,
      age,
      utm_source: clean(body.utm_source) || "direct",
      utm_medium: clean(body.utm_medium) || "",
      utm_campaign: clean(body.utm_campaign) || "",
      utm_content: clean(body.utm_content) || "",
      utm_term: clean(body.utm_term) || "",
    };

    // Pixel (brauzer) bilan bir xil event_id — dublikatni oldini olish uchun
    const eventId =
      typeof body.eventId === "string" && body.eventId.trim()
        ? body.eventId.trim()
        : crypto.randomUUID();

    const eventSourceUrl = typeof body.pageUrl === "string" ? body.pageUrl : undefined;
    const requestSignals = extractRequestSignals(req);

    // Baza yo'q — lid faqat Telegramga tushadi, Meta CAPI'ga esa "Lead" eventi ketadi.
    // Ikkalasi ham forma yuborilishini bloklamasligi uchun parallel va xatolarga chidamli.
    const [telegramResult, metaResult] = await Promise.allSettled([
      sendToTelegram(payload),
      sendMetaLead(payload, eventId, requestSignals, eventSourceUrl),
    ]);

    if (telegramResult.status === "rejected") {
      console.error("Telegram xatosi:", telegramResult.reason);
    }
    if (metaResult.status === "rejected") {
      console.error("Meta CAPI xatosi:", metaResult.reason);
    }

    return NextResponse.json({ ok: true, eventId });
  } catch (error) {
    console.error("Lead yaratish xatosi:", error);
    const message = error instanceof Error ? error.message : "Server xatosi";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
