import { ThemeToggle } from "@/components/theme-toggle";
import { Tabs } from "expo-router";
import { BookOpen, Tags } from "lucide-react-native";

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerTitleStyle: { fontFamily: "Heebo_700Bold", fontSize: 20 },
        tabBarLabelStyle: { fontFamily: "Heebo_500Medium", fontSize: 13 },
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
