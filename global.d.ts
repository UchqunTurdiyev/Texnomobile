declare global {
  interface Window {
    fbq: (...args: unknown[]) => void;
    _fbq?: unknown;
  }

  namespace NodeJS {
    interface ProcessEnv {
      TELEGRAM_BOT_TOKEN?: string;
      TELEGRAM_CHAT_ID?: string;
      FB_PIXEL_ID?: string;
      FB_ACCESS_TOKEN?: string;
      FB_GRAPH_API_VERSION?: string;
      FB_TEST_EVENT_CODE?: string;
      CAPI_PURCHASE_PASSWORD?: string;
      NEXT_PUBLIC_FB_PIXEL_ID?: string;
    }
  }
}

export {};
