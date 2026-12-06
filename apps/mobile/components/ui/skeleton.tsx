import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { Animated, View, type ViewProps } from "react-native";

function Skeleton({ className, ...props }: ViewProps & { className?: string }) {
  const [opacity] = useState(() => new Animated.Value(0.45));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ opacity }}
    >
      <View className={cn("bg-muted rounded-2xl", className)} {...props} />
    </Animated.View>
  );
}

export { Skeleton };
