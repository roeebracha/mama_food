import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";

type EmptyStateProps = {
  title: string;
  body: string;
  icon?: LucideIcon;
  action?: ReactNode;
};

function EmptyState({ title, body, icon, action }: EmptyStateProps) {
  return (
    <View accessibilityLabel={`${title}. ${body}`} className="items-center gap-4 px-6">
      {icon ? (
        <View className="bg-accent h-20 w-20 items-center justify-center rounded-full">
          <Icon as={icon} className="text-accent-foreground" size={32} />
        </View>
      ) : null}
      <View className="gap-2">
        <Text className="text-center" variant="h3">
          {title}
        </Text>
        <Text className="text-muted-foreground text-center">{body}</Text>
      </View>
      {action}
    </View>
  );
}

export { EmptyState };
export type { EmptyStateProps };
