import type {
  AiProvider,
  CreateAiProviderInput,
  UpdateAiProviderInput,
} from "@english-learning/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  useActivateProvider,
  useCreateProvider,
  useDeleteProvider,
  useProviders,
  useUpdateProvider,
} from "../hooks/useProviders";
import { ProviderForm } from "./ProviderForm";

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
