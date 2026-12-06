import { ThemeToggle } from "@/components/theme-toggle";
import { fontFamily } from "@/lib/design";
import { THEME } from "@/lib/theme";
import { Tabs } from "expo-router";
import { BookOpen, Tags } from "lucide-react-native";
import { useColorScheme } from "nativewind";

export default function TabLayout() {
  const { colorScheme } = useColorScheme();
  const colors = THEME[colorScheme === "dark" ? "dark" : "light"];

  return (
    <Tabs
      screenOptions={{
        headerTitleStyle: { fontFamily: fontFamily.bold, fontSize: 22 },
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.foreground,
        headerShadowVisible: false,
        tabBarLabelStyle: { fontFamily: fontFamily.medium, fontSize: 13 },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.mutedForeground,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
        },
        headerRight: () => <ThemeToggle />,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "המתכונים שלי",
          tabBarIcon: ({ color, size }) => <BookOpen color={color} size={size} />,
          tabBarAccessibilityLabel: "המתכונים שלי",
        }}
      />
      <Tabs.Screen
        name="categories"
        options={{
          title: "קטגוריות",
          tabBarIcon: ({ color, size }) => <Tags color={color} size={size} />,
          tabBarAccessibilityLabel: "קטגוריות",
        }}
      />
    </Tabs>
  );
}
