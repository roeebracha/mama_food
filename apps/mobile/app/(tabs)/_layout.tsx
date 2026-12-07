import { ThemeToggle } from "@/components/theme-toggle";
import { fonts } from "@/lib/design-tokens";
import { Tabs } from "expo-router";
import { BookOpen, Tags } from "lucide-react-native";

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerTitleStyle: { fontFamily: fonts.sansSemibold, fontSize: 20 },
        tabBarLabelStyle: { fontFamily: fonts.sansMedium, fontSize: 15 },
        headerRight: () => <ThemeToggle />,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "המתכונים שלי",
          tabBarIcon: ({ color, size }) => <BookOpen color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="categories"
        options={{
          title: "קטגוריות",
          tabBarIcon: ({ color, size }) => <Tags color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
