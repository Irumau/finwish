import type { ReactNode } from "react";
import { BottomNav } from "./BottomNav";

/** Marco común de las pantallas autenticadas: contenido + navegación inferior. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-bg pb-32">
      {children}
      <BottomNav />
    </div>
  );
}
