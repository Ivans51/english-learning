import { useAuth } from "@clerk/react";
import { useTranslation } from "react-i18next";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import ProfilePage from "@/pages/ProfilePage";
import SignInPage from "@/pages/SignInPage";
import SignUpPage from "@/pages/SignUpPage";
import StudyPage from "@/pages/StudyPage";
import TopicDetailPage from "@/pages/TopicDetailPage";
import TopicsPage from "@/pages/TopicsPage";
import TranslatePage from "@/pages/TranslatePage";
import WordsPage from "@/pages/WordsPage";

/** Routes only — data fetching lives in feature hooks, UI in pages/components. */
export default function App() {
  const { t } = useTranslation();
  const { isLoaded, isSignedIn } = useAuth();
  const location = useLocation();

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center text-base text-muted-foreground">
        {t("app.loading")}
      </div>
    );
  }

  if (!isSignedIn) {
    // Preserve where the user was headed so Clerk can return them there after
    // sign-in/sign-up (honored via `redirect_url` + fallbackRedirectUrl).
    const redirectUrl = `${location.pathname}${location.search}${location.hash}`;
    const signInTarget = `/sign-in?redirect_url=${encodeURIComponent(redirectUrl)}`;

    return (
      <Routes>
        <Route path="/sign-in/*" element={<SignInPage />} />
        <Route path="/sign-up/*" element={<SignUpPage />} />
        <Route path="*" element={<Navigate to={signInTarget} replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<Navigate to="/translate" replace />} />
        <Route path="/words" element={<WordsPage />} />
        <Route path="/topics" element={<TopicsPage />} />
        <Route path="/topics/:slug" element={<TopicDetailPage />} />
        <Route path="/study" element={<StudyPage />} />
        <Route path="/translate" element={<TranslatePage />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>
      <Route path="/sign-in/*" element={<Navigate to="/" replace />} />
      <Route path="/sign-up/*" element={<Navigate to="/" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
