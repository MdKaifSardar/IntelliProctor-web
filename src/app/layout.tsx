import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "react-hot-toast";
import ReduxProvider from "@/store/provider";
import ThemeInitializer from "@/components/ThemeInitializer";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "IntelliProctor — AI Proctoring Platform",
  description:
    "Enterprise AI-powered proctoring platform for secure, fair, and intelligent interview management.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="min-h-screen bg-white text-gray-900 dark:bg-gray-950 dark:text-gray-100 antialiased transition-colors duration-200">
        <ReduxProvider>
          <ThemeInitializer />
          <Toaster
            position="top-right"
            toastOptions={{
              className:
                "!bg-white !text-gray-900 dark:!bg-gray-800 dark:!text-gray-100",
              duration: 4000,
            }}
          />
          {children}
        </ReduxProvider>
      </body>
    </html>
  );
}
