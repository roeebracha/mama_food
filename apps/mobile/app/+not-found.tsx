import { Text } from "@/components/ui/text";
import { Link, Stack } from "expo-router";
import { View } from "react-native";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "לא נמצא" }} />
      <View className="bg-background flex-1 items-center justify-center gap-4 px-8">
        <Text variant="h3">המסך לא נמצא</Text>
        <Link href="/">
          <Text className="text-primary font-heebo-medium">חזרה למתכונים</Text>
        </Link>
      </View>
    </>
  );
}
