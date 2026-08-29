import crypto from "crypto";

// Meta (Facebook) Conversions API bilan ishlash uchun umumiy yordamchi.
// Ham /api/lead (avtomatik "Lead"), ham /api/purchase (qo'lda "Purchase") shu yerdan foydalanadi.

const GRAPH_VERSION = process.env.FB_GRAPH_API_VERSION?.trim() || "v21.0";

export function isMetaConfigured(): boolean {
  return Boolean(process.env.FB_PIXEL_ID?.trim() && process.env.FB_ACCESS_TOKEN?.trim());
}

// SHA-256 (lowercase + trim) — Meta talab qiladigan hash formati
export function hashSha256(value: string): string {
  return crypto.createHash("sha256").update(value.trim().toLowerCase()).digest("hex");
}

function firstIp(forwardedFor: string | null): string | undefined {
  if (!forwardedFor) return undefined;
  const ip = forwardedFor.split(",")[0]?.trim();
  return ip || undefined;
}

function readCookie(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("=")) || undefined;
  }
  return undefined;
}

export type MetaUserData = {
  /** Xeshlanmagan telefon (faqat raqamlar yoki + bilan) — ichkarida xeshlanadi */
  phone?: string;
  /** Xeshlanmagan email — ichkarida xeshlanadi */
  email?: string;
  /** Xeshlanmagan ism */
  firstName?: string;
  /** Xeshlanmagan familiya */
  lastName?: string;
};

// Request'dan brauzer ↔ server "ulanishi" uchun kerakli signallarni oladi:
// _fbp / _fbc cookie'lari, client IP va User-Agent. Bular match sifati (EMQ) ni oshiradi.
export function extractRequestSignals(req: Request) {
  const cookie = req.headers.get("cookie");
  const url = new URL(req.url);
  const fbclid = url.searchParams.get("fbclid");

  let fbc = readCookie(cookie, "_fbc");
  if (!fbc && fbclid) {
    fbc = `fb.1.${Date.now()}.${fbclid}`;
  }

  return {
    fbp: readCookie(cookie, "_fbp"),
    fbc,
    clientIpAddress:
      firstIp(req.headers.get("x-forwarded-for")) ||
      req.headers.get("x-real-ip") ||
      undefined,
    clientUserAgent: req.headers.get("user-agent") || undefined,
  };
}

type SendMetaEventArgs = {
  eventName: "Lead" | "Purchase" | (string & {});
  /** Pixel (brauzer) bilan bir xil ID — dublikatning oldini oladi */
  eventId?: string;
  eventTime?: number;
  eventSourceUrl?: string;
  actionSource?: "website" | "system_generated" | "phone_call" | "chat" | "other";
  userData?: MetaUserData;
  requestSignals?: ReturnType<typeof extractRequestSignals>;
  customData?: Record<string, unknown>;
};

export async function sendMetaEvent(args: SendMetaEventArgs): Promise<
  { ok: true; result: unknown } | { ok: false; error: unknown; status?: number }
> {
  const PIXEL_ID = process.env.FB_PIXEL_ID?.trim();
  const ACCESS_TOKEN = process.env.FB_ACCESS_TOKEN?.trim();
  const TEST_EVENT_CODE = process.env.FB_TEST_EVENT_CODE?.trim();

  if (!PIXEL_ID || !ACCESS_TOKEN) {
    console.error("Meta CAPI sozlanmagan (FB_PIXEL_ID / FB_ACCESS_TOKEN .env da yo'q)");
    return { ok: false, error: "Meta CAPI sozlanmagan" };
  }

  const ud = args.userData ?? {};
  const sig = args.requestSignals;

  const user_data: Record<string, unknown> = {};
  const phoneDigits = ud.phone?.replace(/\D/g, "");
  if (phoneDigits) user_data.ph = [hashSha256(phoneDigits)];
  if (ud.email) user_data.em = [hashSha256(ud.email)];
  if (ud.firstName) user_data.fn = [hashSha256(ud.firstName)];
  if (ud.lastName) user_data.ln = [hashSha256(ud.lastName)];
  if (sig?.fbp) user_data.fbp = sig.fbp;
  if (sig?.fbc) user_data.fbc = sig.fbc;
  if (sig?.clientIpAddress) user_data.client_ip_address = sig.clientIpAddress;
  if (sig?.clientUserAgent) user_data.client_user_agent = sig.clientUserAgent;

  const body: Record<string, unknown> = {
    data: [
      {
        event_name: args.eventName,
        event_time: args.eventTime ?? Math.floor(Date.now() / 1000),
        action_source: args.actionSource ?? "website",
        ...(args.eventId ? { event_id: args.eventId } : {}),
        ...(args.eventSourceUrl ? { event_source_url: args.eventSourceUrl } : {}),
        user_data,
        ...(args.customData ? { custom_data: args.customData } : {}),
      },
    ],
    ...(TEST_EVENT_CODE ? { test_event_code: TEST_EVENT_CODE } : {}),
  };

  try {
    const response = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${PIXEL_ID}/events?access_token=${encodeURIComponent(
        ACCESS_TOKEN
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }
    );
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error(`Meta CAPI ${args.eventName} xatosi:`, result);
      return { ok: false, error: result, status: response.status };
    }
    return { ok: true, result };
  } catch (error) {
    console.error(`Meta CAPI ${args.eventName} yuborishda xatolik:`, error);
    return { ok: false, error };
  }
}
