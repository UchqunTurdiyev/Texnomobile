import { NextResponse } from "next/server";
import crypto from "crypto";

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

function hashSha256(value: string): string {
  return crypto.createHash("sha256").update(value.trim().toLowerCase()).digest("hex");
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

// Meta Conversions API'ga "Lead" eventini yuborish (forma yuborilgan zahoti)
async function sendMetaLead(payload: LeadPayload, eventId: string, eventSourceUrl?: string) {
  const PIXEL_ID = process.env.FB_PIXEL_ID;
  const ACCESS_TOKEN = process.env.FB_ACCESS_TOKEN;

  if (!PIXEL_ID || !ACCESS_TOKEN) {
    console.error("Meta CAPI sozlamalari topilmadi (FB_PIXEL_ID / FB_ACCESS_TOKEN .env da yo'q)");
    return;
  }

  const digitsOnlyPhone = payload.phone.replace(/\D/g, "");

  const body = {
    data: [
      {
        event_name: "Lead",
        event_time: Math.floor(Date.now() / 1000),
        event_id: eventId,
        action_source: "website",
        ...(eventSourceUrl ? { event_source_url: eventSourceUrl } : {}),
        user_data: {
          ph: digitsOnlyPhone ? [hashSha256(digitsOnlyPhone)] : [],
        },
        custom_data: {
          content_name: "TexnoBoost ariza",
          utm_source: payload.utm_source || "",
          utm_medium: payload.utm_medium || "",
          utm_campaign: payload.utm_campaign || "",
        },
      },
    ],
  };

  try {
    const response = await fetch(
      `https://graph.facebook.com/v19.0/${PIXEL_ID}/events?access_token=${ACCESS_TOKEN}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }
    );
    const result = await response.json();
    if (!response.ok) {
      console.error("Meta CAPI Lead xatosi:", result);
    } else {
      console.log("Meta CAPI Lead javobi:", result);
    }
  } catch (error) {
    console.error("Meta CAPI Lead yuborishda xatolik:", error);
  }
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

    // Baza yo'q — lid faqat Telegramga tushadi, Meta CAPI'ga esa "Lead" eventi ketadi.
    // Ikkalasi ham forma yuborilishini bloklamasligi uchun parallel va xatolarga chidamli.
    const [telegramResult, metaResult] = await Promise.allSettled([
      sendToTelegram(payload),
      sendMetaLead(payload, eventId, eventSourceUrl),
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
