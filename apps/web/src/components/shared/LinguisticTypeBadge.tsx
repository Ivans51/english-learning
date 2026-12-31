import type { LinguisticType } from "@english-learning/shared";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";

export function LinguisticTypeBadge({
  type,
  className,
}: {
  type: LinguisticType;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <Badge variant="secondary" className={className}>
      {t(`linguistic.types.${type}`)}
    </Badge>
  );
}
