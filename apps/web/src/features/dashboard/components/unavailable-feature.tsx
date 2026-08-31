import { EmptyState } from "@belajargratis/ui";

import { AppIcon, type AppIconName } from "./app-icon";

interface UnavailableFeatureProps {
  readonly description: string;
  readonly icon: AppIconName;
  readonly title: string;
}

export function UnavailableFeature({ description, icon, title }: UnavailableFeatureProps) {
  return (
    <EmptyState
      title={title}
      description={description}
      icon={<AppIcon name={icon} />}
    />
  );
}
