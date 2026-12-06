import { useTranslation } from "react-i18next";
import { ProfileForm } from "@/features/profile/components/ProfileForm";
import { ProviderSettings } from "@/features/profile/components/ProviderSettings";
import { useProfile } from "@/features/profile/hooks/useProfile";
import { useUpdateProfile } from "@/features/profile/hooks/useUpdateProfile";
import type { ApiError } from "@/lib/api";

export default function ProfilePage() {
  const { t } = useTranslation();
  const { data: user, isLoading, error } = useProfile();
  const updateMutation = useUpdateProfile();

  if (error) {
    return (
      <div className="space-y-1">
        <p className="text-base font-medium text-destructive">
          {t("profile.loadError")}
        </p>
        <p className="text-base text-muted-foreground">
          {(error as ApiError).message}
        </p>
      </div>
    );
  }

  if (isLoading || !user) {
    return (
      <p className="text-base text-muted-foreground">{t("profile.loading")}</p>
    );
  }

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("profile.title")}
        </h2>
        <p className="text-base text-muted-foreground">
          {t("profile.subtitle")}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-5">
        <div className="rounded-lg border p-4">
          <p className="text-base text-muted-foreground">
            {t("profile.streak")}
          </p>
          <p className="text-3xl font-bold">
            {t("profile.streakDays", { count: user.streak })}
          </p>
        </div>
        <div className="rounded-lg border p-4">
          <p className="text-base text-muted-foreground">
            {t("profile.dailyGoal")}
          </p>
          <p className="text-3xl font-bold">{user.dailyGoalWords}</p>
        </div>
      </div>

      <div className="w-full sm:max-w-md">
        <ProfileForm
          user={user}
          onSubmit={(patch) => updateMutation.mutate(patch)}
          isSubmitting={updateMutation.isPending}
          error={
            updateMutation.error
              ? (updateMutation.error as ApiError).message
              : null
          }
        />
      </div>

      <div className="w-full border-t pt-6 sm:max-w-xl">
        <ProviderSettings />
      </div>
    </div>
  );
}
