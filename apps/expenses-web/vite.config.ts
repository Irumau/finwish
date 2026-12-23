import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Los paquetes compartidos (@finwish/account) tienen que usar la misma copia que la app: con dos, el router y el
  // caché de datos no se verían entre sí.
  resolve: { dedupe: ["react", "react-dom", "react-router-dom", "@tanstack/react-query", "zustand"] },
  server: { port: 5173 },
});
