import {
  type AiProvider,
  createAiProviderSchema,
} from "@english-learning/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { type Resolver, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PROVIDER_PRESETS } from "../providerPresets";

/** Form values for both modes: the API key is optional when editing. */
export type FormValues = {
  name: string;
  baseUrl: string;
  apiKey?: string;
  model: string;
};

/** Edit mode: same as create, but the API key may be left blank to keep it. */
const editFormSchema = createAiProviderSchema.extend({
  apiKey: z.string().trim().optional(),
});

export function ProviderForm({
  mode,
  provider,
  onSubmit,
  isSubmitting,
  error,
  onCancel,
}: {
  mode: "create" | "edit";
  provider?: AiProvider;
  onSubmit: (values: FormValues) => void;
  isSubmitting: boolean;
  error?: string | null;
  onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const resolver = (mode === "edit"
    ? zodResolver(editFormSchema)
    : zodResolver(createAiProviderSchema)) as unknown as Resolver<FormValues>;

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver,
    defaultValues:
      mode === "edit" && provider
        ? {
            name: provider.name,
            baseUrl: provider.baseUrl,
            apiKey: "",
            model: provider.model,
          }
        : { name: "", baseUrl: "", apiKey: "", model: "" },
  });

  const applyPreset = (preset: (typeof PROVIDER_PRESETS)[number]) => {
    setValue("name", preset.name, { shouldValidate: true });
    setValue("baseUrl", preset.baseUrl, { shouldValidate: true });
    setValue("model", preset.model, { shouldValidate: true });
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4 rounded-lg border p-4"
    >
      <p className="text-base font-medium">
        {mode === "edit"
          ? t("providers.editTitle", {
              name: provider?.name ?? t("providers.addProvider"),
            })
          : t("providers.addTitle")}
      </p>

      <div className="space-y-2">
        <p className="text-sm font-medium">{t("providers.quickFill")}</p>
        <div className="flex flex-wrap gap-2">
          {PROVIDER_PRESETS.map((preset) => (
            <Button
              key={preset.id}
              type="button"
              variant="outline"
              size="sm"
              className="h-9 text-sm"
              onClick={() => applyPreset(preset)}
            >
              {preset.name}
            </Button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          {t("providers.quickFillHint")}
        </p>
        <p className="text-sm text-muted-foreground">
          {t("providers.localHint")}
        </p>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor={`provider-name-${mode}`}
          className="text-base font-medium"
        >
          {t("providers.name")}
        </label>
        <Input
          id={`provider-name-${mode}`}
          className="h-12 text-base"
          placeholder={t("providers.namePlaceholder")}
          {...register("name")}
        />
        {errors.name && (
          <p className="text-base text-destructive">{errors.name.message}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor={`provider-url-${mode}`}
          className="text-base font-medium"
        >
          {t("providers.baseUrl")}
        </label>
        <Input
          id={`provider-url-${mode}`}
          className="h-12 text-base"
          placeholder={t("providers.baseUrlPlaceholder")}
          {...register("baseUrl")}
        />
        {errors.baseUrl && (
          <p className="text-base text-destructive">{errors.baseUrl.message}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor={`provider-key-${mode}`}
          className="text-base font-medium"
        >
          {t("providers.apiKey")}
        </label>
        <Input
          id={`provider-key-${mode}`}
          type="password"
          autoComplete="off"
          className="h-12 text-base"
          placeholder={
            mode === "edit"
              ? t("providers.apiKeyEditPlaceholder")
              : t("providers.apiKeyCreatePlaceholder")
          }
          {...register("apiKey")}
        />
        {mode === "edit" && provider?.hasApiKey && (
          <p className="text-sm text-muted-foreground">
            {t("providers.apiKeySavedHint")}
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          {t("providers.apiKeyNeverShown")}
        </p>
        {errors.apiKey && (
          <p className="text-base text-destructive">{errors.apiKey.message}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor={`provider-model-${mode}`}
          className="text-base font-medium"
        >
          {t("providers.model")}
        </label>
        <Input
          id={`provider-model-${mode}`}
          className="h-12 text-base"
          placeholder={t("providers.modelPlaceholder")}
          {...register("model")}
        />
        {errors.model && (
          <p className="text-base text-destructive">{errors.model.message}</p>
        )}
      </div>

      {error && <p className="text-base text-destructive">{error}</p>}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Button
          type="submit"
          className="h-12 w-full text-base sm:w-auto"
          disabled={isSubmitting}
        >
          {isSubmitting
            ? t("common.saving")
            : mode === "edit"
              ? t("providers.saveChanges")
              : t("providers.addProvider")}
        </Button>
        {mode === "edit" && onCancel && (
          <Button
            type="button"
            variant="ghost"
            className="h-12 w-full text-base sm:w-auto"
            onClick={onCancel}
          >
            {t("common.cancel")}
          </Button>
        )}
      </div>
    </form>
  );
}
