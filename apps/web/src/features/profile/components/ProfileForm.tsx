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
 * Mistral, so explanations get easier or deeper with it.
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
      dailyGoalWords: user.dailyGoalWords,
    },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-1">
        <label htmlFor="profile-name" className="text-sm font-medium">
          {t("profile.displayName")}
        </label>
        <Input id="profile-name" {...register("displayName")} />
        {errors.displayName && (
          <p className="text-sm text-destructive">
            {errors.displayName.message}
          </p>
        )}
      </div>

      <div className="space-y-1">
        <label htmlFor="profile-level" className="text-sm font-medium">
          {t("profile.englishLevel")}
        </label>
        <select
          id="profile-level"
          {...register("englishLevel")}
          className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs"
        >
          {LEVELS.map((level) => (
            <option key={level} value={level}>
              {level}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted-foreground">
          {t("profile.levelHelp")}
        </p>
        {errors.englishLevel && (
          <p className="text-sm text-destructive">
            {errors.englishLevel.message}
          </p>
        )}
      </div>

      <div className="space-y-1">
        <label htmlFor="profile-goal" className="text-sm font-medium">
          {t("profile.dailyGoal")}
        </label>
        <Input
          id="profile-goal"
          type="number"
          min={1}
          max={200}
          {...register("dailyGoalWords", { valueAsNumber: true })}
        />
        {errors.dailyGoalWords && (
          <p className="text-sm text-destructive">
            {errors.dailyGoalWords.message}
          </p>
        )}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? t("common.saving") : t("profile.save")}
      </Button>
    </form>
  );
}
