This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
# Texnomobile

## Lidlar oqimi (baza yo'q)

Bu loyihada ma'lumotlar bazasi yo'q. Bosh sahifadagi (`/`) forma yuborilganda:

1. Lid Telegram botga (`TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID`) xabar sifatida yuboriladi.
2. Shu bilan bir vaqtda Meta Conversions API'ga avtomatik `Lead` eventi ketadi, brauzerdagi
   Facebook Pixel'i bilan bir xil `eventID` orqali (dublikatning oldi olinadi).

Haqiqiy sotuv (to'lov) bo'lganda, `/purchase` sahifasi orqali qo'lda `Purchase` eventini
Meta'ga yuborish mumkin — bu sahifa parol bilan himoyalangan (`CAPI_PURCHASE_PASSWORD`) va
hech qanday bazaga bog'liq emas.

Kerakli environment o'zgaruvchilar `.env.example` faylida ko'rsatilgan.
Haqiqiy qiymatlarni `.env.local` ga yozing (`.env*` git'ga tushmaydi):

```
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
NEXT_PUBLIC_FB_PIXEL_ID=   # brauzer Pixel'i (layout.tsx)
FB_PIXEL_ID=               # server CAPI — NEXT_PUBLIC_FB_PIXEL_ID bilan BIR XIL
FB_ACCESS_TOKEN=           # Meta CAPI access token
CAPI_PURCHASE_PASSWORD=
# ixtiyoriy: FB_GRAPH_API_VERSION (default v21.0), FB_TEST_EVENT_CODE
```

**Pixel ↔ CAPI ulanishi:**

- Brauzerdagi Pixel ID `NEXT_PUBLIC_FB_PIXEL_ID` dan olinadi, endi `layout.tsx`
   da hardcode qilinmaydi. `NEXT_PUBLIC_FB_PIXEL_ID` va `FB_PIXEL_ID` bir xil
  bo'lishi shart — aks holda Pixel va CAPI eventlari alohida hisoblanadi.
- `Lead` eventi brauzerda (`fbq('track','Lead', …, { eventID })`) va serverda
  (CAPI, xuddi shu `event_id`) bir vaqtda yuboriladi — Meta ularni `event_id`
  orqali bitta deb hisoblaydi (deduplikatsiya).
- Server CAPI so'rovi `_fbp` / `_fbc` cookie'lari, client IP va User-Agent'ni
  ham qo'shadi (match sifati / EMQ uchun). Barcha xeshlanadigan maydonlar
  (telefon, ism) SHA-256 bilan xeshlanadi.
- Barcha CAPI mantiq `lib/meta-capi.ts` da.
