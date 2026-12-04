import { useState, type ReactNode } from "react";
import { Outlet } from "react-router-dom";
import { AppFrame } from "@/components/features/bandora/panel/ui/app-frame";
import { SessionReplaced } from "@/components/features/bandora/panel/auth/session-replaced";
import { AuthProvider, useAuth } from "@/src/auth/auth-provider";
import { GuestLocaleProvider } from "@/src/auth/guest-locale";
import { I18nProvider, type Locale } from "@/src/i18n";

/** Signed-in locale comes from the account. Guests choose fa or en in memory, never from browser storage. */
function LocaleBridge({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const [guest, setGuest] = useState<Locale>("fa");
  return (
    <GuestLocaleProvider onChange={setGuest}>
      <I18nProvider locale={me?.user.locale ?? guest}>{children}</I18nProvider>
    </GuestLocaleProvider>
  );
}

function Screen() {
  const { status } = useAuth();
  return <AppFrame>{status === "replaced" ? <SessionReplaced /> : <Outlet />}</AppFrame>;
}

/** Route layout for /login and /app/*: session, language, tokens and fonts. The landing page stays outside it. */
export function AuthLayout() {
  return (
    <AuthProvider>
      <LocaleBridge>
        <Screen />
      </LocaleBridge>
    </AuthProvider>
  );
}
