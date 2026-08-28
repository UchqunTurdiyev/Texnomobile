import { NextResponse } from "next/server";
import crypto from "crypto";

// Bazasiz, qo'lda "Purchase" eventini Meta CAPI'ga yuborish uchun himoyalangan endpoint.
// /purchase sahifasidagi forma shu route'ga murojaat qiladi (parol bilan).
export const dynamic = "force-dynamic";

function hashSha256(value: string): string {
  return crypto.createHash("sha256").update(value.trim().toLowerCase()).digest("hex");
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { phone, name, value, currency = "UZS", password } = body ?? {};

    const requiredPassword = process.env.CAPI_PURCHASE_PASSWORD;
    if (!requiredPassword) {
      console.error("CAPI_PURCHASE_PASSWORD .env da sozlanmagan");
      return NextResponse.json(
        { ok: false, error: "Server sozlanmagan (CAPI_PURCHASE_PASSWORD yo'q)" },
        { status: 500 }
      );
    }
    if (typeof password !== "string" || password !== requiredPassword) {
      return NextResponse.json({ ok: false, error: "Parol noto'g'ri!" }, { status: 403 });
    }

    const cleanPhone = typeof phone === "string" ? phone.trim() : "";
    const digitsOnlyPhone = cleanPhone.replace(/\D/g, "");
    if (!digitsOnlyPhone) {
      return NextResponse.json({ ok: false, error: "Telefon raqam kiritilmagan" }, { status: 400 });
    }

    const numericValue = Number(value);
    if (!Number.isFinite(numericValue) || numericValue <= 0) {
      return NextResponse.json({ ok: false, error: "Summa noto'g'ri" }, { status: 400 });
    }

    const PIXEL_ID = process.env.FB_PIXEL_ID;
    const ACCESS_TOKEN = process.env.FB_ACCESS_TOKEN;
    if (!PIXEL_ID || !ACCESS_TOKEN) {
      console.error("Meta CAPI sozlamalari topilmadi (FB_PIXEL_ID / FB_ACCESS_TOKEN .env da yo'q)");
      return NextResponse.json(
        { ok: false, error: "Server sozlanmagan (FB_PIXEL_ID / FB_ACCESS_TOKEN yo'q)" },
        { status: 500 }
      );
    }

    const fbData = {
      data: [
        {
          event_name: "Purchase",
          event_time: Math.floor(Date.now() / 1000),
          action_source: "system_generated",
          user_data: {
            ph: [hashSha256(digitsOnlyPhone)],
          },
          custom_data: {
            value: numericValue,
            currency: typeof currency === "string" && currency ? currency : "UZS",
            content_name: typeof name === "string" ? name : "",
          },
        },
      ],
    };

    const response = await fetch(
      `https://graph.facebook.com/v19.0/${PIXEL_ID}/events?access_token=${ACCESS_TOKEN}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fbData),
      }
    );

    const result = await response.json();
    if (!response.ok) {
      console.error("Meta CAPI Purchase xatosi:", result);
      return NextResponse.json({ ok: false, error: result }, { status: 502 });
    }

    return NextResponse.json({ ok: true, result });
  } catch (error) {
    console.error("Purchase yuborishda xatolik:", error);
    const message = error instanceof Error ? error.message : "Server xatosi";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
