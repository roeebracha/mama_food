import { useLibrary, useRecipe } from "@/components/library-provider";
import { RecipeMark } from "@/components/recipe-mark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { apiBaseUrl, apiJson } from "@/lib/api/library";
import { getSupabase } from "@/lib/auth/client";
import { cardShadow, type ColorSchemeName } from "@/lib/design";
import { categoryNames, formatDuration, sourceLabel } from "@/lib/recipe-labels";
import type { Ingredient } from "@mama/shared";
import { Link, Stack, useLocalSearchParams } from "expo-router";
import { SearchX } from "lucide-react-native";
import { useColorScheme } from "nativewind";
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
  const { colorScheme } = useColorScheme();
  const scheme: ColorSchemeName = colorScheme === "dark" ? "dark" : "light";
  const recipe = useRecipe(recipeId(params.id));

  if (!recipe) {
    return (
      <>
        <Stack.Screen options={{ title: "מתכון" }} />
        <View className="bg-background flex-1 justify-center">
          <EmptyState
            action={
              <Link href="/" asChild>
                <Button accessibilityLabel="חזרה למתכונים" variant="secondary">
                  <Text>חזרה למתכונים</Text>
                </Button>
              </Link>
            }
            body="יכול להיות שהוא נמחק, או שהקישור לא מדויק."
            icon={SearchX}
            title="המתכון לא נמצא"
          />
        </View>
      </>
    );
  }

  const names = categoryNames(recipe, categories);
  const original = recipe.originalImages[0];
  const preview = original ? previewFor(original.path) : undefined;
  const steps = [...recipe.steps].sort((left, right) => left.order - right.order);

  return (
    <>
      <Stack.Screen options={{ title: recipe.title }} />
      <ScrollView className="bg-background flex-1" contentContainerClassName="gap-6 px-5 pb-12 pt-4">
        {original ? (
          <RecipePhoto id={recipe.id} localUri={preview} path={original.path} title={recipe.title} />
        ) : (
          <RecipeMark className="h-56 w-full rounded-3xl" id={recipe.id} title={recipe.title} />
        )}
        <View className="gap-3">
          <Text accessibilityRole="header" className="font-heebo-bold text-3xl">
            {recipe.title}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {recipe.prepTimeMinutes !== null ? (
              <Badge variant="secondary">
                <Text>הכנה {formatDuration(recipe.prepTimeMinutes)}</Text>
              </Badge>
            ) : null}
            {recipe.cookTimeMinutes !== null ? (
              <Badge variant="secondary">
                <Text>בישול {formatDuration(recipe.cookTimeMinutes)}</Text>
              </Badge>
            ) : null}
            {recipe.servings !== null ? (
              <Badge variant="secondary">
                <Text>{recipe.servings} מנות</Text>
              </Badge>
            ) : null}
            <Badge variant="outline">
              <Text>{sourceLabel(recipe.sourceType)}</Text>
            </Badge>
            {names.map((name) => (
              <Badge key={name} variant="secondary">
                <Text>{name}</Text>
              </Badge>
            ))}
          </View>
          {recipe.notes ? (
            <View className="bg-accent rounded-3xl px-4 py-3">
              <Text className="text-accent-foreground">{recipe.notes}</Text>
            </View>
          ) : null}
        </View>
        <View className="bg-card border-border gap-3 rounded-3xl border p-4" style={cardShadow(scheme)}>
          <Text variant="h4">מצרכים</Text>
          {recipe.ingredients.map((ingredient, index) => (
            <View
              key={ingredient.id}
              className={
                index === recipe.ingredients.length - 1
                  ? "flex-row items-start gap-3"
                  : "border-border flex-row items-start gap-3 border-b pb-3"
              }
            >
              <View className="bg-primary mt-2 h-2.5 w-2.5 rounded-full" />
              <Text className="flex-1">{formatIngredient(ingredient)}</Text>
            </View>
          ))}
        </View>
        <View className="gap-4">
          <Text variant="h4">אופן ההכנה</Text>
          {steps.map((step) => (
            <View key={step.id} className="flex-row items-start gap-3">
              <View className="bg-secondary mt-0.5 h-9 w-9 items-center justify-center rounded-full">
                <Text className="font-heebo-bold">{step.order}</Text>
              </View>
              <Text className="flex-1">{step.text}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </>
  );
}

function RecipePhoto({
  path,
  localUri,
  title,
  id,
}: {
  path: string;
  localUri?: string;
  title: string;
  id: string;
}) {
  const [remote, setRemote] = useState<string | null>(null);
  const [settled, setSettled] = useState(Boolean(localUri) || !apiBaseUrl());
  const uri = localUri ?? remote ?? undefined;

  useEffect(() => {
    if (localUri || !apiBaseUrl()) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const token = (await getSupabase()?.auth.getSession())?.data.session?.access_token;
        if (!token) {
          return;
        }
        const body = await apiJson<{ signedUrl: string }>(
          `/v1/images?path=${encodeURIComponent(path)}`,
          token,
        );
        if (!cancelled) {
          setRemote(body.signedUrl);
        }
      } finally {
        if (!cancelled) {
          setSettled(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [localUri, path]);

  if (uri) {
    return (
      <Image
        accessibilityIgnoresInvertColors
        accessibilityLabel="התמונה המקורית"
        source={{ uri }}
        style={{ width: "100%", height: 224, borderRadius: 24 }}
      />
    );
  }
  if (!settled) {
    return <Skeleton className="h-56 w-full rounded-3xl" />;
  }
  return <RecipeMark className="h-56 w-full rounded-3xl" id={id} title={title} />;
}
