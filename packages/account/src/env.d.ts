/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL base del API. Por defecto http://localhost:3000/api/v1 */
  readonly VITE_API_URL?: string;
  /** Dirección de cada app, para pasar de una a otra desde la navegación. Una ruta ("/wishlist") también vale. */
  readonly VITE_EXPENSES_URL?: string;
  readonly VITE_WISHLIST_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
