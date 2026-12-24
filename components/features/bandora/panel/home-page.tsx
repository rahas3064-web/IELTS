import { useAuth } from "@/src/auth/auth-provider";
import { BandoraThemeProvider } from "@/src/design-system/provider";
import { ReturningDashboard } from "./home/returning-dashboard";
import { useFrame } from "./shell/frame-context";

export function HomePage() {
  const { me } = useAuth();
  const { data, loading, failed, refetch } = useFrame();
  const assessed = Boolean(me?.placementCompleted);

  return (
    <BandoraThemeProvider>
      <ReturningDashboard data={data} loading={loading} failed={failed}
        retry={() => void refetch()} assessed={assessed} />
    </BandoraThemeProvider>
  );
}
