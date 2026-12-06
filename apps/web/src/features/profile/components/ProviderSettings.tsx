import {
  type AiProvider,
  type CreateAiProviderInput,
  createAiProviderSchema,
  type UpdateAiProviderInput,
} from "@english-learning/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { type Resolver, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  useActivateProvider,
  useCreateProvider,
  useDeleteProvider,
  useProviders,
  useUpdateProvider,
} from "../hooks/useProviders";

/** Form values for both modes: the API key is optional when editing. */
type FormValues = {
  name: string;
  baseUrl: string;
  apiKey?: string;
  model: string;
};

/** Edit mode: same as create, but the API key may be left blank to keep it. */
const editFormSchema = createAiProviderSchema.extend({
  apiKey: z.string().trim().optional(),
});

/**
 * Settings for user-configured, OpenAI-compatible AI providers. The active
 * provider is used by the server. API keys are encrypted at rest and never
 * returned to the client.
 */
export function ProviderSettings() {
  const { t } = useTranslation();
  const { data: providers, isLoading, error } = useProviders();
  const createMutation = useCreateProvider();
  const updateMutation = useUpdateProvider();
  const activateMutation = useActivateProvider();
  const deleteMutation = useDeleteProvider();

  const [editing, setEditing] = useState<AiProvider | null>(null);
  // Bumped after a successful create to remount (and clear) the add form.
  const [formKey, setFormKey] = useState(0);

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-lg font-semibold">{t("providers.title")}</h3>
        <p className="text-base text-muted-foreground">
          {t("providers.description")}
        </p>
      </div>

      {isLoading && (
        <p className="text-base text-muted-foreground">{t("common.loading")}</p>
      )}
      {error && (
        <p className="text-base text-destructive">
          {t("providers.loadError")}{" "}
          {(error as Error).message ?? t("providers.pleaseTryAgain")}
        </p>
      )}

      {providers && providers.length > 0 && (
        <ul className="space-y-3">
          {providers.map((provider: AiProvider) => (
            <li
              key={provider.id}
              className="flex flex-col gap-3 rounded-lg border p-4"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-base font-medium">
                    {provider.name}
                  </span>
                  {provider.isActive && (
                    <Badge variant="secondary" className="text-sm">
                      {t("providers.active")}
                    </Badge>
                  )}
                  {!provider.hasApiKey && (
                    <Badge variant="outline" className="text-sm">
                      {t("providers.noKey")}
                    </Badge>
                  )}
                </div>
                <p className="truncate text-sm text-muted-foreground">
                  {provider.model} · {provider.baseUrl}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 flex-1 text-base sm:flex-none"
                  onClick={() => setEditing(provider)}
                >
                  {t("common.edit")}
                </Button>
                {!provider.isActive && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 flex-1 text-base sm:flex-none"
                    disabled={activateMutation.isPending}
                    onClick={() => activateMutation.mutate(provider.id)}
                  >
                    {t("common.use")}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 flex-1 text-base sm:flex-none"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(provider.id)}
                >
                  {t("common.delete")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing ? (
        <ProviderForm
          key={`edit-${editing.id}`}
          mode="edit"
          provider={editing}
          isSubmitting={updateMutation.isPending}
          error={
            updateMutation.error
              ? (updateMutation.error as Error).message
              : null
          }
          onSubmit={(values) => {
            const input: UpdateAiProviderInput = {
              name: values.name,
              baseUrl: values.baseUrl,
              model: values.model,
              ...(values.apiKey ? { apiKey: values.apiKey } : {}),
            };
            updateMutation.mutate(
              { id: editing.id, input },
              { onSuccess: () => setEditing(null) },
            );
          }}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <ProviderForm
          key={`create-${formKey}`}
          mode="create"
          isSubmitting={createMutation.isPending}
          error={
            createMutation.error
              ? (createMutation.error as Error).message
              : null
          }
          onSubmit={(values) => {
            const input: CreateAiProviderInput = {
              name: values.name,
              baseUrl: values.baseUrl,
              apiKey: values.apiKey ?? "",
              model: values.model,
            };
            createMutation.mutate(input, {
              onSuccess: () => setFormKey((key) => key + 1),
            });
          }}
        />
      )}
    </div>
  );
}

function ProviderForm({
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
