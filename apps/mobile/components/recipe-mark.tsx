import { fontFamily, plateFor, type ColorSchemeName } from "@/lib/design";
import { cn } from "@/lib/utils";
import { useColorScheme } from "nativewind";
import { Text, View, type ViewProps } from "react-native";

type RecipeMarkProps = ViewProps & {
  id: string;
  title: string;
  className?: string;
};

function RecipeMark({ id, title, className, style, ...props }: RecipeMarkProps) {
  const { colorScheme } = useColorScheme();
  const scheme: ColorSchemeName = colorScheme === "dark" ? "dark" : "light";
  const plate = plateFor(id, scheme);
  const letter = title.trim().slice(0, 1) || "מ";

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={cn("items-center justify-center overflow-hidden", className)}
      style={[style, { backgroundColor: plate.wash }]}
      {...props}
    >
      <Text
        style={{
          color: plate.ink,
          fontFamily: fontFamily.bold,
          fontSize: 32,
          lineHeight: 40,
        }}
      >
        {letter}
      </Text>
    </View>
  );
}

export { RecipeMark };
