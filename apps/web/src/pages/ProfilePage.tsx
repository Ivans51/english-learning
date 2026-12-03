import { ProfileForm } from "@/features/profile/components/ProfileForm";
import { ProviderSettings } from "@/features/profile/components/ProviderSettings";
import { useProfile } from "@/features/profile/hooks/useProfile";
import { useUpdateProfile } from "@/features/profile/hooks/useUpdateProfile";
import type { ApiError } from "@/lib/api";

export default function ProfilePage() {
  const { data: user, isLoading, error } = useProfile();
  const updateMutation = useUpdateProfile();

  if (error) {
    return (
      <div className="space-y-1">
        <p className="text-destructive">Could not load your profile.</p>
        <p className="text-sm text-muted-foreground">
          {(error as ApiError).message}
        </p>
      </div>
    );
  }

  if (isLoading || !user) {
    return <p>Loading profile…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Profile</h2>
        <p className="text-sm text-muted-foreground">
          Your level decides how AI explanations are written, and your daily
          goal tracks progress.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-md border p-4">
          <p className="text-sm text-muted-foreground">Current streak</p>
          <p className="text-2xl font-semibold">{user.streak} days</p>
        </div>
        <div className="rounded-md border p-4">
          <p className="text-sm text-muted-foreground">Daily word goal</p>
          <p className="text-2xl font-semibold">{user.dailyGoalWords}</p>
        </div>
      </div>

      <div className="max-w-md">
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

      <div className="max-w-xl border-t pt-6">
        <ProviderSettings />
      </div>
    </div>
  );
}
