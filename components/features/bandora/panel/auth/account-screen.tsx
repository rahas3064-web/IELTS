import type { ReactNode } from "react";
import { useTheme } from "next-themes";
import { learnerPalette } from "../ui/learner-palette";
import "./account-screen.css";

export function AccountScreen({ children }: { children: ReactNode }) {
  const { resolvedTheme } = useTheme();
  return (
    <div className="bd-learner bd-account-screen" data-palette="cool"
      style={learnerPalette(resolvedTheme === "dark" ? "dark" : "light")}>
      <main className="bd-auth">{children}</main>
    </div>
  );
}
