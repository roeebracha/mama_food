import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { MoonStar, Sun } from "lucide-react-native";
import { useColorScheme } from "nativewind";

export function ThemeToggle() {
  const { colorScheme, toggleColorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";

  return (
    <Button
      accessibilityLabel={isDark ? "מצב בהיר" : "מצב כהה"}
      className="rounded-full"
      onPress={toggleColorScheme}
      size="icon"
      variant="ghost"
    >
      <Icon as={isDark ? Sun : MoonStar} className="size-5" />
    </Button>
  );
}
