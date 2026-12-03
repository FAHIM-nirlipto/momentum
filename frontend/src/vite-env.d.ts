/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Backend origin when the app is not served behind the same origin (default: same origin + dev proxy). */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}