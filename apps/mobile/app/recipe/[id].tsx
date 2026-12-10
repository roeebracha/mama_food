import { useLibrary, useRecipe } from "@/components/library-provider";
import { useMamaReact } from "@/components/mama-provider";
import { SourceLink } from "@/components/source-link";
import { Text } from "@/components/ui/text";
import { apiBaseUrl, apiJson } from "@/lib/api/library";
import { runWithLiveSession } from "@/lib/auth/live-session";
import { MAMA_DOCK_CLEARANCE } from "@/lib/mama-stage";
import { categoryNames, sourceLabel, timeSummary } from "@/lib/recipe-labels";
import type { Ingredient } from "@mama/shared";
import { Link, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Image, ScrollView, View } from "react-native";

function recipeId(id: string | string[] | undefined): string | undefined {
  return Array.isArray(id) ? id[0] : id;
}

function formatIngredient(ingredient: Ingredient): string {
  const amount = [ingredient.quantity === null ? null : String(ingredient.quantity), ingredient.unit]
    .filter((part) => part !== null && part.length > 0)
    .join(" ");
  const line = amount.length > 0 ? `${amount} ${ingredient.name}` : ingredient.name;
  return ingredient.note ? `${line} · ${ingredient.note}` : line;
}

export default function RecipeScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const { categories, previewFor } = useLibrary();
  const recipe = useRecipe(recipeId(params.id));
  const react = useMamaReact();
  const openedId = recipe?.id;

  useEffect(() => {
    if (openedId) {
      react({ type: "recipe.opened", recipeId: openedId });
    }
  }, [openedId, react]);

  if (!recipe) {
    return (
      <>
        <Stack.Screen options={{ title: "מתכון" }} />
        <View className="bg-background flex-1 items-center justify-center gap-3 px-8">
          <Text>המתכון לא נמצא</Text>
          <Link href="/recipes">
            <Text className="text-primary">חזרה למתכונים</Text>
          </Link>
        </View>
      </>
    );
  }

  const summary = timeSummary(recipe);
  const names = categoryNames(recipe, categories);
  const original = recipe.originalImages[0];
  const preview = original ? previewFor(original.path) : undefined;
  const steps = [...recipe.steps].sort((left, right) => left.order - right.order);

  return (
    <>
      <Stack.Screen options={{ title: recipe.title }} />
      <ScrollView
        className="bg-background flex-1"
        contentContainerClassName="gap-5 px-4 pt-4"
        contentContainerStyle={{ paddingBottom: MAMA_DOCK_CLEARANCE }}
      >
        {original ? <RecipePhoto localUri={preview} path={original.path} /> : null}
        <View className="gap-1">
          <Text className="font-sans-bold text-2xl">{recipe.title}</Text>
          {summary ? <Text className="text-muted-foreground">{summary}</Text> : null}
          <Text className="text-muted-foreground text-caption">
            {[sourceLabel(recipe.sourceType), ...names].join(" · ")}
          </Text>
          {recipe.sourceUrl ? <SourceLink url={recipe.sourceUrl} /> : null}
          {recipe.notes ? <Text>{recipe.notes}</Text> : null}
        </View>
        <View className="gap-2">
          <Text className="font-sans-bold">מצרכים</Text>
          {recipe.ingredients.map((ingredient) => (
            <Text key={ingredient.id}>{formatIngredient(ingredient)}</Text>
          ))}
        </View>
        <View className="gap-2">
          <Text className="font-sans-bold">אופן ההכנה</Text>
          {steps.map((step) => (
            <Text key={step.id}>
              {step.order}. {step.text}
            </Text>
          ))}
        </View>
      </ScrollView>
    </>
  );
}

function RecipePhoto({ path, localUri }: { path: string; localUri?: string }) {
  const [remote, setRemote] = useState<string | null>(null);
  const uri = localUri ?? remote ?? undefined;

  useEffect(() => {
    if (localUri || !apiBaseUrl()) {
      return;
    }
    let cancelled = false;
    void (async () => {
      const body = await runWithLiveSession((token) =>
        apiJson<{ signedUrl: string }>(`/v1/images?path=${encodeURIComponent(path)}`, token),
      );
      if (!cancelled && body) {
        setRemote(body.signedUrl);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [localUri, path]);

  if (!uri) {
    return null;
  }
  return (
    <Image
      accessibilityIgnoresInvertColors
      accessibilityLabel="התמונה המקורית"
      source={{ uri }}
      style={{ width: "100%", height: 160, borderRadius: 12 }}
    />
  );
}
