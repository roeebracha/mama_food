import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { Pressable } from "react-native";

type ChipProps = Omit<React.ComponentProps<typeof Pressable>, "children"> & {
  label: string;
  selected?: boolean;
};

function Chip({ label, selected = false, className, ...props }: ChipProps) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={cn(
        "min-h-11 items-center justify-center rounded-full px-4",
        selected ? "bg-primary" : "border-border bg-secondary border",
        className,
      )}
      {...props}
    >
      <Text className={selected ? "text-primary-foreground font-heebo-medium" : "font-heebo-medium"}>
        {label}
      </Text>
    </Pressable>
  );
}

export { Chip };
export type { ChipProps };
