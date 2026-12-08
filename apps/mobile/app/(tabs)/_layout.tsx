import { TabBar } from "@/components/tab-bar";
import { ThemeToggle } from "@/components/theme-toggle";
import { fonts } from "@/lib/design-tokens";
import { Tabs } from "expo-router";
import { BookOpen, House, Sparkles, Tags } from "lucide-react-native";

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerTitleStyle: { fontFamily: fonts.sansSemibold, fontSize: 20 },
        headerRight: () => <ThemeToggle />,
      }}
      tabBar={(props) => <TabBar {...props} />}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "בית",
          headerShown: false,
          tabBarIcon: ({ color, size, focused }) => <House color={color} size={size} strokeWidth={focused ? 2.5 : 2} />,
        }}
      />
      <Tabs.Screen
        name="recipes"
        options={{
          title: "המתכונים שלי",
          tabBarLabel: "מתכונים",
          tabBarIcon: ({ color, size, focused }) => <BookOpen color={color} size={size} strokeWidth={focused ? 2.5 : 2} />,
        }}
      />
      <Tabs.Screen
        name="categories"
        options={{
          title: "קטגוריות",
          tabBarIcon: ({ color, size, focused }) => <Tags color={color} size={size} strokeWidth={focused ? 2.5 : 2} />,
        }}
      />
      <Tabs.Screen
        name="mama-ai"
        options={{
          title: "mamaAI",
          tabBarIcon: ({ color, size, focused }) => <Sparkles color={color} size={size} strokeWidth={focused ? 2.5 : 2} />,
        }}
      />
    </Tabs>
  );
}
