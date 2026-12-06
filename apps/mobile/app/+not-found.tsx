import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Text } from "@/components/ui/text";
import { Link, Stack } from "expo-router";
import { SearchX } from "lucide-react-native";
import { View } from "react-native";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "לא נמצא" }} />
      <View className="bg-background flex-1 justify-center">
        <EmptyState
          action={
            <Link href="/" asChild>
              <Button accessibilityLabel="חזרה למתכונים" variant="secondary">
                <Text>חזרה למתכונים</Text>
              </Button>
            </Link>
          }
          body="הכתובת הזו לא מובילה למסך במאמא."
          icon={SearchX}
          title="המסך לא נמצא"
        />
      </View>
    </>
  );
}
