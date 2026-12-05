import { useLibrary, useRecipe } from "@/components/library-provider";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { recipeIdParam } from "@/lib/find-recipe";
import { categoryNames, formatIngredient, sourceLabel, timeSummary } from "@/lib/recipe-labels";
import { swatchFor } from "@/lib/swatch";
import { Link, Stack, useLocalSearchParams } from "expo-router";
import { Image, ScrollView, View } from "react-native";

export default function RecipeScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const { categories, previewFor } = useLibrary();
  const recipe = useRecipe(recipeIdParam(params.id));

  if (!recipe) {
    return (
      <>
        <Stack.Screen options={{ title: "מתכון" }} />
        <View className="bg-background flex-1 items-center justify-center gap-3 px-8">
          <Text variant="h3">המתכון לא נמצא</Text>
          <Link href="/">
            <Text className="text-primary font-heebo-medium">חזרה למתכונים</Text>
          </Link>
        </View>
      </>
    );
  }

  const summary = timeSummary(recipe);
  const names = categoryNames(recipe, categories);
  const original = recipe.originalImages[0];
  const preview = original ? previewFor(original.path) : undefined;

  return (
    <>
      <Stack.Screen options={{ title: recipe.title }} />
      <ScrollView className="bg-background flex-1" contentContainerClassName="gap-6 px-4 pb-10 pt-4">
        {preview ? (
          <Image
            accessibilityIgnoresInvertColors
            accessibilityLabel="התמונה המקורית"
            source={{ uri: preview }}
            style={{ width: "100%", height: 220, borderRadius: 16 }}
          />
        ) : (
          <View
            className="h-44 items-center justify-center rounded-2xl"
            style={{ backgroundColor: swatchFor(recipe.id) }}
          >
            <Text className="font-heebo-bold text-lg text-white">
              {recipe.originalImages.length > 0 ? "התמונה המקורית" : "אין תמונה מקורית"}
            </Text>
          </View>
        )}

        <View className="gap-2">
          <Text variant="h2">{recipe.title}</Text>
          {summary ? <Text className="text-muted-foreground">{summary}</Text> : null}
          <Text className="text-muted-foreground text-sm">
            {[sourceLabel(recipe.sourceType), ...names].join(" · ")}
          </Text>
          {recipe.notes ? <Text>{recipe.notes}</Text> : null}
        </View>

        <Link href={{ pathname: "/cook/[id]", params: { id: recipe.id } }} asChild>
          <Button accessibilityLabel="מצב בישול" size="lg">
            <Text>מצב בישול</Text>
          </Button>
        </Link>

        <View className="gap-3">
          <Text variant="h3">מצרכים</Text>
          {recipe.ingredients.map((ingredient) => (
            <Text key={ingredient.id}>{formatIngredient(ingredient)}</Text>
          ))}
        </View>

        <View className="gap-3">
          <Text variant="h4">אופן ההכנה</Text>
          {recipe.steps.map((step) => (
            <View key={step.id} className="flex-row items-start gap-3">
              <Text className="text-primary font-heebo-bold text-xl">{step.order}</Text>
              <Text className="flex-1">{step.text}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </>
  );
}
