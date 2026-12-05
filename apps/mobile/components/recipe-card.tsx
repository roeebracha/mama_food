import { categoryNames, sourceLabel, timeSummary } from "@/lib/recipe-labels";
import { swatchFor } from "@/lib/swatch";
import { Badge } from "@/components/ui/badge";
import { Text } from "@/components/ui/text";
import type { Category, Recipe } from "@mama/shared";
import { Link } from "expo-router";
import { Image, Pressable, View } from "react-native";

type RecipeCardProps = {
  recipe: Recipe;
  categories: readonly Category[];
  layout: "list" | "grid";
  previewUri?: string;
};

export function RecipeCard({ recipe, categories, layout, previewUri }: RecipeCardProps) {
  const names = categoryNames(recipe, categories);
  const summary = timeSummary(recipe);
  const isGrid = layout === "grid";

  return (
    <Link
      href={{ pathname: "/recipe/[id]", params: { id: recipe.id } }}
      asChild
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={recipe.title}
        className="bg-card border-border active:opacity-90 rounded-xl border p-3"
      >
        <View className={isGrid ? "gap-3" : "flex-row items-center gap-3"}>
          {previewUri ? (
            <Image
              accessibilityIgnoresInvertColors
              source={{ uri: previewUri }}
              style={
                isGrid
                  ? { width: "100%", height: 96, borderRadius: 12 }
                  : { width: 64, height: 64, borderRadius: 12 }
              }
            />
          ) : (
            <View
              className={isGrid ? "h-16 w-full rounded-lg" : "h-16 w-16 rounded-lg"}
              style={{ backgroundColor: swatchFor(recipe.id) }}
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
