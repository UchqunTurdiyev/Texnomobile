import { NextResponse } from "next/server";
import crypto from "crypto";
import { extractRequestSignals, sendMetaEvent } from "@/lib/meta-capi";

// Bazasiz, qo'lda "Purchase" eventini Meta CAPI'ga yuborish uchun himoyalangan endpoint.
// /purchase sahifasidagi forma shu route'ga murojaat qiladi (parol bilan).
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { phone, name, value, currency = "UZS", password, eventId } = body ?? {};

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

    const resolvedEventId =
      typeof eventId === "string" && eventId.trim() ? eventId.trim() : crypto.randomUUID();

    const [firstName, ...rest] =
      typeof name === "string" ? name.split(/\s+/).filter(Boolean) : [];

    const result = await sendMetaEvent({
      eventName: "Purchase",
      eventId: resolvedEventId,
      // Qo'lda kiritilgan sotuv — brauzer sessiyasi yo'q, shuning uchun system_generated
      actionSource: "system_generated",
      requestSignals: extractRequestSignals(req),
      userData: {
        phone: digitsOnlyPhone,
        firstName: firstName || undefined,
        lastName: rest.length ? rest.join(" ") : undefined,
      },
      customData: {
        value: numericValue,
        currency: typeof currency === "string" && currency ? currency : "UZS",
        content_name: typeof name === "string" ? name : "",
      },
    });

    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 502 });
    }

    return NextResponse.json({ ok: true, eventId: resolvedEventId, result: result.result });
  } catch (error) {
    console.error("Purchase yuborishda xatolik:", error);
    const message = error instanceof Error ? error.message : "Server xatosi";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
