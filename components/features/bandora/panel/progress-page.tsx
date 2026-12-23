import Alert from "@mui/material/Alert";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import { Award, ChartNoAxesColumn } from "lucide-react";
import { useT } from "@/src/i18n";
import { WeekCalendar } from "./home/week-calendar";
import { geometry } from "@/src/design-system/tokens";
import { BandoraThemeProvider } from "@/src/design-system/provider";
import { BdIcon } from "@/components/features/bandora/panel/icons/bd-icon";
import { useFrame, type FrameData } from "@/components/features/bandora/panel/shell/frame-context";

type Achievements = Pick<FrameData, "streak" | "badges"> & Partial<Pick<FrameData, "xp">>;

function ProgressSections({ achievements }: { achievements?: Achievements }) {
  const { t, digits, locale } = useT();
  const best = achievements?.streak.best ?? 0;
  const badges = achievements?.badges ?? [];

  return (
    <div className="grid gap-4 lg:grid-cols-3" aria-busy={!achievements}>
      <Card component="section" variant="outlined" aria-labelledby="progress-streak" sx={{ p: { xs: 4, sm: 6 } }}>
        <div className="flex items-center gap-2">
          <Typography component="span" color="primary" className="flex"><BdIcon name="streak-flame" size={20} /></Typography>
          <Typography id="progress-streak" component="h3" variant="h4">{t("progress.bestTitle")}</Typography>
        </div>
        <div className="mt-3">
          {!achievements ? (
            <Skeleton variant="text" width="72%" sx={{ typography: "h3" }} />
          ) : best > 0 ? (
            <Typography component="p" variant="h3" sx={{ fontVariantNumeric: "tabular-nums" }}>
              {t(best === 1 ? "progress.streakDay" : "progress.streakDays", { n: digits(best) })}
            </Typography>
          ) : (
            <Typography color="text.secondary">{t("progress.bestEmpty")}</Typography>
          )}
        </div>
      </Card>
      <Card component="section" variant="outlined" aria-labelledby="progress-badges" className="min-w-0 lg:col-span-2" sx={{ p: { xs: 4, sm: 6 } }}>
        <div className="flex items-center gap-2">
          <Typography component="span" color="primary" className="flex"><Award size={20} aria-hidden="true" /></Typography>
          <Typography id="progress-badges" component="h3" variant="h4">{t("progress.badgesTitle")}</Typography>
        </div>
        <div className="mt-3">
          {!achievements ? (
            <List disablePadding aria-hidden="true">
              {[78, 93, 60].map((width) => (
                <ListItem key={width} disableGutters><Skeleton variant="text" width={width + "%"} sx={{ typography: "body1" }} /></ListItem>
              ))}
            </List>
          ) : badges.length > 0 ? (
            <List disablePadding>
              {badges.map((badge, index) => (
                <ListItem key={badge.key} disableGutters divider={index < badges.length - 1}>
                  <Typography dir="auto" sx={{ overflowWrap: "anywhere" }}>{locale === "fa" ? badge.titleFa : badge.titleEn}</Typography>
                </ListItem>
              ))}
            </List>
          ) : (
            <Typography color="text.secondary">{t("progress.badgesEmpty")}</Typography>
          )}
        </div>
      </Card>
    </div>
  );
}

function ProgressContent({ achievements, loading = false }: { achievements?: Achievements; loading?: boolean }) {
  const { t } = useT();

  return (
    <Box component="section" aria-labelledby="progress-title" className="ods-progress grid gap-4"
      sx={{ bgcolor: "background.default", color: "text.primary", borderRadius: geometry.radius.card + "px", p: { xs: 3, sm: 4, md: 6 } }}>
      <header>
        <Typography id="progress-title" component="h2" variant="h2" color="text.primary"><ChartNoAxesColumn aria-hidden="true" />{t("nav.progress")}</Typography>
        <Typography color="text.secondary">{t("progress.summary")}</Typography>
        {achievements?.xp && <Typography component="p" className="vr-xp"><bdi dir="ltr">{achievements.xp.total} XP</bdi></Typography>}
      </header>
      {achievements || loading ? (
        <>
          {loading && <span role="status" className="sr-only">{t("state.loading")}</span>}
          <ProgressSections achievements={achievements} />
        </>
      ) : (
        <Alert severity="error" role="alert">{t("progress.loadError")}</Alert>
      )}
    </Box>
  );
}

/** Best streak and earned badges from the existing frame payload. */
export function AchievementsPage(achievements: Achievements) {
  return <ProgressContent achievements={achievements} />;
}

export function ProgressPage() {
  const { data, loading } = useFrame();
  return (
    <BandoraThemeProvider>
      {data ? <AchievementsPage streak={data.streak} badges={data.badges} xp={data.xp} /> : <ProgressContent loading={loading} />}
      {data?.week.days.length ? <WeekCalendar week={data.week} /> : null}
    </BandoraThemeProvider>
  );
}
