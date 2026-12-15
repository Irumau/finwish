/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL base del API. Por defecto http://localhost:3000/api/v1 */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
