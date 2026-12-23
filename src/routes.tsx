import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import Link from "@/components/link";
import { LandingPage } from "@/components/features/bandora/landing-page";
import { LoginPage } from "@/components/features/bandora/panel/auth/login-page";
import { SignupPage } from "@/components/features/bandora/panel/auth/signup-page";
import { HomePage } from "@/components/features/bandora/panel/home-page";
import { SoonPage } from "@/components/features/bandora/panel/home/soon-page";
import { LessonDonePage } from "@/components/features/bandora/panel/home/lesson-done";
import { LearningPathPage } from "@/components/features/bandora/panel/home/learning-path";
import { LessonStubPage } from "@/components/features/bandora/panel/home/lesson-page";
import { OnboardingPage } from "@/components/features/bandora/panel/onboarding/onboarding-page";
import { PlacementIntro } from "@/components/features/bandora/panel/onboarding/placement-intro";
import { AppShell } from "@/components/features/bandora/panel/shell";
import { NotificationsPage } from "@/components/features/bandora/panel/shell/notifications-page";
import { ProfilePage, SubscriptionPage, UnpublishedSection } from "@/components/features/bandora/panel/account-pages";
import { CardSkeleton } from "@/components/features/bandora/panel/ui/states";
import { AdminReviewPage } from "@/components/features/bandora/panel/admin/admin-review-page";
import { PlacementPage } from "@/components/features/bandora/panel/placement/placement-page";
import { PlacementResultPage } from "@/components/features/bandora/panel/placement/result-page";
import { PlanPage } from "@/components/features/bandora/panel/plan/plan-page";
import { PracticePage } from "@/components/features/bandora/panel/practice/practice-page";
import { AssistantPage } from "@/components/features/bandora/panel/assistant/assistant-page";
import { MockPage } from "@/components/features/bandora/panel/mock/mock-page";
import { PagePlaceholder } from "@/components/features/bandora/panel/ui/states";
import { AuthLayout } from "@/src/auth/auth-layout";
import { AdminHome } from "@/components/features/bandora/panel/admin/admin-home";
import { AdminLoginPage } from "@/components/features/bandora/panel/admin/admin-login-page";
import { GuestOnly, RequireAuth } from "@/src/auth/guards";
import { PrivacyPage } from "@/components/features/bandora/legal/privacy";
import { RefundPage } from "@/components/features/bandora/legal/refund";
import { TermsPage } from "@/components/features/bandora/legal/terms";

const ProgressPage = lazy(() => import("@/components/features/bandora/panel/progress-page")
  .then(({ ProgressPage }) => ({ default: ProgressPage })));
const SpeakingLessonPage = lazy(() => import("@/components/features/bandora/panel/speaking-lesson/page")
  .then(({ SpeakingLessonPage }) => ({ default: SpeakingLessonPage })));

function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <h1 className="text-2xl font-semibold">این صفحه وجود ندارد</h1>
        <p className="mt-2 text-sm text-muted-foreground">This page is not part of the product.</p>
        <Link href="/" className="mt-4 inline-block text-primary underline-offset-4 hover:underline">
          بازگشت
        </Link>
      </div>
    </main>
  );
}

function Placeholder({ titleKey }: { titleKey: string }) {
  return <PagePlaceholder titleKey={titleKey} />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route path="/admin" element={<AdminHome />} />
      <Route path="/admin/review" element={<AdminReviewPage />} />
      <Route element={<AuthLayout />}>
        <Route
          path="/login"
          element={
            <GuestOnly>
              <LoginPage />
            </GuestOnly>
          }
        />
        <Route path="/signup" element={<GuestOnly><SignupPage /></GuestOnly>} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/refund" element={<RefundPage />} />
        <Route
          path="/app/onboarding"
          element={
            <RequireAuth onboarding="incomplete">
              <OnboardingPage />
            </RequireAuth>
          }
        />
        <Route
          path="/app/placement/intro"
          element={
            <RequireAuth>
              <PlacementIntro />
            </RequireAuth>
          }
        />
        <Route
          path="/app"
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
        >
          <Route index element={<HomePage />} />
          <Route path="learning-path" element={<LearningPathPage />} />
          <Route path="grammar/:chapterKey" element={<SoonPage />} />
          <Route path="learn/:nodeId" element={<SoonPage activity />} />
          <Route path="lessons/:nodeId/done" element={<LessonDonePage />} />
          <Route path="lessons/:nodeId" element={<LessonStubPage />} />
          <Route path="lesson-executions/:executionId" element={<Suspense fallback={<CardSkeleton />}><SpeakingLessonPage /></Suspense>} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="placement" element={<PlacementPage />} />
          <Route path="placement/result" element={<PlacementResultPage />} />
          <Route path="plan" element={<PlanPage />} />
          <Route path="practice" element={<PracticePage />} />
          <Route path="feedback" element={<UnpublishedSection titleKey="nav.feedback" />} />
          <Route path="progress" element={<Suspense fallback={<CardSkeleton />}><ProgressPage /></Suspense>} />
          <Route path="mock" element={<MockPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="subscription" element={<SubscriptionPage />} />
          <Route path="assistant" element={<AssistantPage />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
