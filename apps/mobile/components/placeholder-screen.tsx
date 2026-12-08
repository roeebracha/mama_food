import { Text } from "@/components/ui/text";
import { View } from "react-native";

type PlaceholderScreenProps = {
  title: string;
  body: string;
};

export function PlaceholderScreen({ title, body }: PlaceholderScreenProps) {
  return (
    <View className="bg-background flex-1 items-center justify-center gap-3 px-8">
      <Text className="text-center" variant="title2">
        {title}
      </Text>
      <Text className="text-muted-foreground text-center">{body}</Text>
    </View>
  );
}
