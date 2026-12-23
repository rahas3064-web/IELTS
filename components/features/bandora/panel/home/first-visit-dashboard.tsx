import { Box, Button, Paper, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { ArrowUpLeft, ArrowUpRight, Clock3, Target } from "lucide-react";
import { Link } from "react-router-dom";
import { useT } from "@/src/i18n";
import { geometry } from "@/src/design-system/tokens";
import { PLACEMENT_TIMES } from "../onboarding/onboarding-rules";
import type { FrameData } from "../shell/frame-context";
import { dashboardLayout } from "./dashboard-layout";

const copy = {
  fa: {
    title: "از سطح فعلی‌ات شروع کن",
    intro: "با تعیین سطح، بهتر می‌فهمی روی کدام مهارت‌ها باید تمرکز کنی. اگر آماده نیستی، می‌توانی فعلاً تمرین کنی.",
    placement: "شروع تعیین سطح",
    practice: "تمرین بدون تعیین سطح",
    assessment: "تعیین سطح در بندورا",
    quick: "آزمون سریع",
    full: "آزمون کامل",
    minutes: "دقیقه",
    note: "نتیجه برآورد آموزشی است، نه نمرهٔ رسمی آیلتس.",
    target: "نمرهٔ هدف تو",
    plan: "برنامهٔ امروز",
    planStatus: "فعالیت انجام شده",
    viewPlan: "مشاهدهٔ برنامه",
    resume: "ادامهٔ فعالیت قبلی",
    review: "مرور فعالیت قبلی",
  },
  en: {
    title: "Start where you are",
    intro: "Take a placement assessment to learn which skills need your attention. Not ready? You can practise first.",
    placement: "Start placement",
    practice: "Practise without placement",
    assessment: "Your placement options",
    quick: "Quick assessment",
    full: "Full assessment",
    minutes: "min",
    note: "Results are educational estimates, not official IELTS scores.",
    target: "Your target band",
    plan: "Today’s plan",
    planStatus: "activities completed",
    viewPlan: "View study plan",
    resume: "Resume your previous activity",
    review: "Review your previous activity",
  },
} as const;

type Props = {
  targetBand?: number | null;
  plan?: FrameData["planToday"];
  resumeId?: string | null;
  completedId?: string | null;
};

/** First visit: real routes, one primary action, honest unassessed state. */
export function FirstVisitDashboard({ targetBand, plan, resumeId, completedId }: Props) {
  const { locale, digits } = useT();
  const theme = useTheme();
  const c = copy[locale];
  const Arrow = locale === "fa" ? ArrowUpLeft : ArrowUpRight;
  const previous = resumeId ?? completedId;
  const options = [
    { label: c.quick, minutes: PLACEMENT_TIMES.quick.total },
    { label: c.full, minutes: PLACEMENT_TIMES.full.total },
  ];

  return (
    <Box component="section" aria-labelledby="first-visit-title" className="rd-dashboard" sx={dashboardLayout}>
      <Paper variant="outlined" sx={{ borderRadius: `${geometry.radius.card}px`, minWidth: 0 }}>
        <Box sx={{ p: { xs: 5, md: 7 }, display: "flex", flexDirection: "column", justifyContent: "center", gap: 4, minWidth: 0 }}>
          <Typography id="first-visit-title" component="h2" variant="h1" sx={{ maxWidth: "20ch", textWrap: "balance" }}>{c.title}</Typography>
          <Typography variant="bodyLarge" color="text.secondary" sx={{ maxWidth: "42ch" }}>{c.intro}</Typography>
          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2, pt: 2, "& > a": { minHeight: geometry.mobileActionHeight }, "& > a:first-of-type": { width: { xs: "100%", sm: "auto" } } }}>
            <Button component={Link} to="/app/placement/intro" variant="contained" style={{ color: theme.palette.primary.contrastText }} endIcon={<Arrow size={18} aria-hidden="true" />}>{c.placement}</Button>
            <Button component={Link} to="/app/practice" variant="text">{c.practice}</Button>
          </Box>
          {previous && (
            <Button component={Link} to={`/app/lesson-executions/${encodeURIComponent(previous)}`} variant="text" sx={{ alignSelf: "flex-start", minHeight: geometry.mobileActionHeight }}>
              {resumeId ? c.resume : c.review}
            </Button>
          )}
        </Box>
      </Paper>

        <Paper component="aside" variant="outlined" sx={{ p: { xs: 5, md: 7 }, borderRadius: `${geometry.radius.card}px`, display: "grid", gap: 4, minWidth: 0 }}>
          <Typography component="h3" variant="h3">{c.assessment}</Typography>
          <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 3 }}>
            {options.map((option) => (
              <Box component="li" key={option.label} sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 3, borderBottom: "1px solid", borderColor: "divider", pb: 3 }}>
                <Typography variant="body1">{option.label}</Typography>
                <Box sx={{ display: "flex", alignItems: "center", gap: 2, color: "text.secondary", flexShrink: 0 }}>
                  <Clock3 size={16} aria-hidden="true" />
                  <Typography variant="body2"><bdi>{digits(option.minutes)}</bdi> {c.minutes}</Typography>
                </Box>
              </Box>
            ))}
          </Box>
          <Typography variant="body2" color="text.secondary">{c.note}</Typography>
          {targetBand != null && (
            <Box sx={{ display: "flex", alignItems: "center", gap: 3, pt: 2 }}>
              <Target size={20} aria-hidden="true" />
              <Typography component="p" variant="body2">{c.target}: <Box component="strong" sx={{ fontVariantNumeric: "tabular-nums" }}><bdi>{digits(targetBand.toFixed(1))}</bdi></Box></Typography>
            </Box>
          )}
        </Paper>
      {plan?.hasPlan && (
        <Paper variant="outlined" sx={{ p: { xs: 5, md: 6 }, borderRadius: `${geometry.radius.card}px`, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 4 }}>
          <Box>
            <Typography component="h3" variant="h3">{c.plan}</Typography>
            <Typography color="text.secondary"><bdi dir="ltr">{digits(plan.done)} / {digits(plan.total)}</bdi> {c.planStatus}</Typography>
          </Box>
          <Button component={Link} to="/app/plan" variant="text" sx={{ minHeight: geometry.mobileActionHeight }}>{c.viewPlan}</Button>
        </Paper>
      )}
    </Box>
  );
}
