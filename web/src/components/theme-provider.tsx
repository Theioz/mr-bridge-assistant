"use client";

import { useState } from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ThemePreference } from "@/lib/theme";

export function ThemeProvider({
  children,
  defaultTheme,
  nonce,
}: {
  children: React.ReactNode;
  defaultTheme: ThemePreference;
  nonce?: string;
}) {
  // The CSP that governs this document is the one it was loaded with. Saving the theme re-renders
  // the root layout in a new request with a new nonce; next-themes would then stamp that one on
  // the <style> it injects to suppress transitions, and the browser would block it.
  const [documentNonce] = useState(nonce);

  return (
    <NextThemesProvider
      attribute="data-theme"
      defaultTheme={defaultTheme}
      enableSystem
      disableTransitionOnChange
      nonce={documentNonce}
    >
      {children}
    </NextThemesProvider>
  );
}
