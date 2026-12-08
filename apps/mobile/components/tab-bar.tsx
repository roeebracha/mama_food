import { useMamaStage } from "@/components/mama-provider";
import { Text } from "@/components/ui/text";
import { THEME } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { Tabs } from "expo-router";
import { useColorScheme } from "nativewind";
import { Pressable, View } from "react-native";

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>>[0];

/**
 * The floating pill tab bar (Design System: TabBar). It keeps its own row in the layout,
 * so screens are never hidden under it. Each tab's icon and label come from its options.
 */
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: TabBarProps) {
  const { colorScheme } = useColorScheme();
  const palette = THEME[colorScheme === "dark" ? "dark" : "light"];
  // Mama's dock sits just above this bar (ADR-025).
  const { setTabBarHeight } = useMamaStage();

  return (
    <View
      className="bg-background px-5 pt-2"
      onLayout={(event) => setTabBarHeight(event.nativeEvent.layout.height)}
      style={{ paddingBottom: Math.max(insets.bottom, 12) }}
    >
      <View
        accessibilityRole="tablist"
        className="bg-card border-border flex-row gap-1 rounded-full border p-2 shadow-md shadow-black/10"
      >
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const options = descriptors[route.key]?.options;
          const label = typeof options?.tabBarLabel === "string" ? options.tabBarLabel : (options?.title ?? route.name);
          const color = focused ? palette.foreground : palette["muted-foreground"];

          return (
            <Pressable
              key={route.key}
              accessibilityLabel={label}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              className={cn("min-h-[60px] flex-1 items-center justify-center gap-0.5 rounded-full", focused && "bg-muted")}
              onPress={() => {
                const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) {
                  navigateToTab(route.key);
                }
              }}
            >
              {options?.tabBarIcon?.({ focused, color, size: 24 })}
              <Text className={cn(focused ? "font-sans-semibold text-foreground" : "text-muted-foreground")} variant="labelSm">
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
