// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";

// The one typeface of the app. next/font serves it from this site, so pages do not call Google at run time.
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });

export const metadata: Metadata = {
  title: "Sunrise Bakery Management System",
  description: "Products, ingredients, production, customer orders, counter sales and reports for Sunrise Bakery",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={figtree.variable}>
      <body className="font-sans antialiased">
        {children}
        <Toaster position="top-right" />
      </body>
    </html>
  );
}
