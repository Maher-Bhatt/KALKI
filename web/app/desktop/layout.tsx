import { PixelVista } from "../PixelVista";
import type { ReactNode } from "react";

export const metadata = { robots: { index: false, follow: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return <div className="identity vista-frame vista-desktop"><PixelVista world="launch"/>{children}</div>;
}
