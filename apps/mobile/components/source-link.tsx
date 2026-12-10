import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { siteName } from "@/lib/mama-chat";
import { Globe } from "lucide-react-native";
import { Linking, Pressable } from "react-native";

// The page a `link` recipe came from. It is someone else's address, so it is
// shown as a link to open, never rendered (ADR-026).
export function SourceLink({ url }: { url: string }) {
  return (
    <Pressable
      accessibilityHint="פותח את הדף בדפדפן"
      accessibilityRole="link"
      className="min-h-touch flex-row items-center gap-2 self-start active:opacity-80"
      onPress={() => void Linking.openURL(url)}
    >
      <Icon as={Globe} className="text-muted-foreground" size={20} />
      <Text className="text-muted-foreground underline">{`מהדף ${siteName(url)}`}</Text>
    </Pressable>
  );
}
