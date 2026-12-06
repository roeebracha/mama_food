import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { View } from "react-native";

type NoticeProps = {
  children: string;
  tone?: "error" | "info";
};

function Notice({ children, tone = "info" }: NoticeProps) {
  const error = tone === "error";
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      className={cn(
        "rounded-2xl border px-4 py-3",
        error ? "border-destructive/40 bg-destructive/10" : "border-border bg-accent",
      )}
    >
      <Text className={cn("text-center", error ? "text-destructive" : "text-accent-foreground")}>
        {children}
      </Text>
    </View>
  );
}

export { Notice };
export type { NoticeProps };
