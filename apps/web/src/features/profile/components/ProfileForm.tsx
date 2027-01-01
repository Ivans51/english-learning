import {
  levelSchema,
  type UpdateProfileInput,
  type User,
  updateProfileSchema,
} from "@english-learning/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const LEVELS = levelSchema.options;

/**
 * Level + daily goal + display name. The level is what the API passes to
 * the active AI provider, so explanations get easier or deeper with it.
 */
export function ProfileForm({
  user,
  onSubmit,
  isSubmitting,
  error,
}: {
  user: User;
  onSubmit: (input: UpdateProfileInput) => void;
  isSubmitting: boolean;
  error?: string | null;
}) {
  const { t } = useTranslation();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdateProfileInput>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      displayName: user.displayName,
      englishLevel: user.englishLevel,
      dailyReviewLimit: user.dailyReviewLimit,
    },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      <div className="space-y-1.5">
        <label htmlFor="profile-name" className="text-base font-medium">
          {t("profile.displayName")}
        </label>
        <Input
          id="profile-name"
          className="h-12 text-base"
          {...register("displayName")}
        />
        {errors.displayName && (
          <p className="text-base text-destructive">
            {errors.displayName.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="profile-level" className="text-base font-medium">
          {t("profile.englishLevel")}
        </label>
        <select
          id="profile-level"
          {...register("englishLevel")}
          className="h-12 w-full rounded-lg border border-input bg-background px-3 text-base shadow-xs"
        >
          {LEVELS.map((level) => (
            <option key={level} value={level}>
              {level}
            </option>
          ))}
        </select>
        <p className="text-sm text-muted-foreground">
          {t("profile.levelHelp")}
        </p>
        {errors.englishLevel && (
          <p className="text-base text-destructive">
            {errors.englishLevel.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="profile-goal" className="text-base font-medium">
          {t("profile.dailyGoal")}
        </label>
        <Input
          id="profile-goal"
          type="number"
          min={5}
          max={20}
          className="h-12 text-base"
          {...register("dailyReviewLimit", { valueAsNumber: true })}
        />
        {errors.dailyReviewLimit && (
          <p className="text-base text-destructive">
            {errors.dailyReviewLimit.message}
          </p>
        )}
      </div>

      {error && <p className="text-base text-destructive">{error}</p>}

      <Button
        type="submit"
        className="h-12 w-full text-base"
        disabled={isSubmitting}
      >
        {isSubmitting ? t("common.saving") : t("profile.save")}
      </Button>
    </form>
  );
}
