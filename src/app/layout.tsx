import type { Metadata } from "next";
import { Instrument_Sans, Newsreader } from "next/font/google";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

const instrumentSans = Instrument_Sans({
  variable: "--font-instrument-sans",
  subsets: ["latin"],
  display: "swap",
});

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "4-H Club Calapan City Federation | Learning by Doing",
    template: "%s | 4-H Calapan",
  },
  description:
    "Official digital platform of the 4-H Club Calapan City Federation (Calapan City, Oriental Mindoro) — empowering out-of-school and in-school youth through agricultural programs, livelihood projects, chapters, and membership.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${instrumentSans.variable} ${newsreader.variable} h-full`}
    >
      <body className="min-h-full flex flex-col bg-[#F7F6F0] text-[#202923] font-sans">
        {children}
        <ToastProvider />
      </body>
    </html>
  );
}
