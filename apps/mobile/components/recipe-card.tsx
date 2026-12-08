import { sourceLabel, timeSummary } from "@/lib/recipe-labels";
import { Badge } from "@/components/ui/badge";
import { Text } from "@/components/ui/text";
import { categoryStyle } from "@/lib/category-style";
import { categoryColor, type CategoryColor } from "@/lib/design-tokens";
import { cn } from "@/lib/utils";
import type { Category, Recipe } from "@mama/shared";
import { Link } from "expo-router";
import { Image, Pressable, View } from "react-native";

// Whole class names, so Tailwind sees them when it scans this file.
const CATEGORY_CLASSES: Record<CategoryColor, { soft: string; ink: string }> = {
  grandma: { soft: "bg-cat-grandma-soft", ink: "text-cat-grandma-ink" },
  shabbat: { soft: "bg-cat-shabbat-soft", ink: "text-cat-shabbat-ink" },
  weekday: { soft: "bg-cat-weekday-soft", ink: "text-cat-weekday-ink" },
  baking: { soft: "bg-cat-baking-soft", ink: "text-cat-baking-ink" },
  salads: { soft: "bg-cat-salads-soft", ink: "text-cat-salads-ink" },
  soups: { soft: "bg-cat-soups-soft", ink: "text-cat-soups-ink" },
};

type RecipeCardProps = {
  recipe: Recipe;
  categories: readonly Category[];
  layout: "list" | "grid";
  previewUri?: string;
};

export function RecipeCard({ recipe, categories, layout, previewUri }: RecipeCardProps) {
  const byId = new Map(categories.map((category) => [category.id, category.name]));
  const labels = recipe.categoryIds.flatMap((id) => {
    const name = byId.get(id);
    return name ? [{ id, name }] : [];
  });
  const summary = timeSummary(recipe);
  const isGrid = layout === "grid";
  const first = labels[0];
  const markColor = CATEGORY_CLASSES[first ? categoryStyle(first).color : categoryColor(recipe.id)];
  const letter = [...recipe.title.trim()][0] ?? "";

  return (
    <Link
      href={{ pathname: "/recipe/[id]", params: { id: recipe.id } }}
      asChild
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={recipe.title}
        className="bg-card active:opacity-90 rounded-tile p-3 shadow-sm shadow-black/5"
      >
        <View className={isGrid ? "gap-3" : "flex-row items-center gap-4"}>
          {previewUri ? (
            <Image
              accessibilityIgnoresInvertColors
              source={{ uri: previewUri }}
              style={
                isGrid
                  ? { width: "100%", height: 132, borderRadius: 22 }
                  : { width: 80, height: 80, borderRadius: 22 }
              }
            />
          ) : (
            <View
              accessible={false}
              className={cn(
                "rounded-squircle items-center justify-center",
                isGrid ? "h-[132px] w-full" : "h-20 w-20",
                markColor.soft
              )}
            >
              <Text className={cn("font-sans-bold text-4xl leading-[44px]", markColor.ink)}>{letter}</Text>
            </View>
          )}
          <View className="min-w-0 flex-1 gap-1">
            <Text numberOfLines={2} variant="title3">
              {recipe.title}
            </Text>
            {summary ? (
              <Text className="text-muted-foreground" numberOfLines={2} variant="caption">
                {summary}
              </Text>
            ) : null}
            <View className="mt-1 flex-row flex-wrap gap-2">
              {labels.slice(0, 2).map(({ id, name }) => {
                const color = CATEGORY_CLASSES[categoryStyle({ id, name }).color];
                return (
                  <Badge className={color.soft} key={id}>
                    <Text className={color.ink}>{name}</Text>
                  </Badge>
                );
              })}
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
