import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <div className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8">{children}</div>;
}
