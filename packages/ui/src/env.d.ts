// Lo único de Vite que usa este paquete: la carpeta desde la que se sirve cada app ("/" o "/wishlist/").
interface ImportMetaEnv {
  readonly BASE_URL: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
