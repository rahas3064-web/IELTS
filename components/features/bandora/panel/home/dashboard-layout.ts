export const dashboardLayout = {
  mx: "auto",
  maxWidth: 1120,
  display: "grid",
  gap: { xs: 4, md: 6 },
  gridTemplateColumns: { xs: "minmax(0,1fr)", lg: "minmax(0,1.58fr) minmax(0,1fr)" },
  alignItems: "start",
} as const;
