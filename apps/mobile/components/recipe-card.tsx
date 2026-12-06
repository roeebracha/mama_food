import { RecipeMark } from "@/components/recipe-mark";
import { Badge } from "@/components/ui/badge";
import { Text } from "@/components/ui/text";
import { cardShadow, type ColorSchemeName } from "@/lib/design";
import { categoryNames, sourceLabel, timeSummary } from "@/lib/recipe-labels";
import type { Category, Recipe } from "@mama/shared";
import { Link } from "expo-router";
import { useColorScheme } from "nativewind";
import { Image, Pressable, View } from "react-native";

type RecipeCardProps = {
  recipe: Recipe;
  categories: readonly Category[];
  layout: "list" | "grid";
  previewUri?: string;
};

export function RecipeCard({ recipe, categories, layout, previewUri }: RecipeCardProps) {
  const { colorScheme } = useColorScheme();
  const scheme: ColorSchemeName = colorScheme === "dark" ? "dark" : "light";
  const names = categoryNames(recipe, categories);
  const summary = timeSummary(recipe);
  const isGrid = layout === "grid";

  return (
    <Link href={{ pathname: "/recipe/[id]", params: { id: recipe.id } }} asChild>
      <Pressable
        accessibilityLabel={recipe.title}
        accessibilityRole="button"
        className="bg-card border-border active:opacity-90 rounded-3xl border p-3"
        style={cardShadow(scheme)}
      >
        <View className={isGrid ? "gap-3" : "flex-row items-center gap-3"}>
          {previewUri ? (
            <Image
              accessibilityIgnoresInvertColors
              source={{ uri: previewUri }}
              style={
                isGrid
                  ? { width: "100%", height: 148, borderRadius: 18 }
                  : { width: 84, height: 84, borderRadius: 18 }
              }
            />
          ) : (
            <RecipeMark
              className={isGrid ? "h-36 w-full rounded-2xl" : "h-[84px] w-[84px] rounded-2xl"}
              id={recipe.id}
              title={recipe.title}
            />
          )}
          <View className="min-w-0 flex-1 gap-1">
            <Text className="font-heebo-bold text-xl" numberOfLines={2}>
              {recipe.title}
            </Text>
            {summary ? (
              <Text className="text-muted-foreground text-sm" numberOfLines={2}>
                {summary}
              </Text>
            ) : null}
            <View className="mt-1 flex-row flex-wrap gap-1">
              {names.slice(0, 2).map((name) => (
                <Badge key={name} variant="secondary">
                  <Text>{name}</Text>
                </Badge>
              ))}
              <Badge variant="outline">
                <Text>{sourceLabel(recipe.sourceType)}</Text>
              </Badge>
            </View>
          </View>
        </View>
      </Pressable>
    </Link>
  );
}
