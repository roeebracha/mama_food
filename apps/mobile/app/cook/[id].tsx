import { useRecipe } from "@/components/library-provider";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { recipeIdParam } from "@/lib/find-recipe";
import { formatIngredient } from "@/lib/recipe-labels";
import { useKeepAwake } from "expo-keep-awake";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

export default function CookScreen() {
  useKeepAwake("cook-mode");
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const recipe = useRecipe(recipeIdParam(params.id));
  const [index, setIndex] = useState(0);
  const [showIngredients, setShowIngredients] = useState(false);

  if (!recipe) {
    return (
      <>
        <Stack.Screen options={{ title: "מצב בישול" }} />
        <View className="bg-background flex-1 items-center justify-center px-8">
          <Text variant="h3">המתכון לא נמצא</Text>
        </View>
      </>
    );
  }

  const step = recipe.steps[index];
  const total = recipe.steps.length;
  const atStart = index === 0;
  const atEnd = index >= total - 1;

  return (
    <>
      <Stack.Screen options={{ title: recipe.title }} />
      <View className="bg-background flex-1 px-5 pb-8 pt-4">
        <View className="bg-muted h-2 overflow-hidden rounded-full">
          <View
            className="bg-primary h-full self-start"
            style={{ width: total === 0 ? "0%" : `${((index + 1) / total) * 100}%` }}
          />
        </View>
        <Text className="text-muted-foreground mt-3 text-center">
          {total === 0 ? "אין שלבים" : `שלב ${index + 1} מתוך ${total}`}
        </Text>

        <Pressable
          accessibilityRole="button"
          className="mt-4 self-start rounded-full px-1 py-2"
          onPress={() => setShowIngredients((open) => !open)}
        >
          <Text className="text-primary font-heebo-medium">
            {showIngredients ? "הסתירו מצרכים" : "הציגו מצרכים"}
          </Text>
        </Pressable>

        {showIngredients ? (
          <ScrollView className="max-h-40 mt-2" contentContainerClassName="gap-2">
            {recipe.ingredients.map((ingredient) => (
              <Text key={ingredient.id} className="text-base">
                {formatIngredient(ingredient)}
              </Text>
            ))}
          </ScrollView>
        ) : null}

        <View className="flex-1 items-center justify-center px-2">
          <Text className="text-center text-4xl leading-relaxed">
            {step ? step.text : "למתכון הזה אין שלבי הכנה."}
          </Text>
        </View>

        <View className="flex-row gap-3">
          <Button
            className="flex-1"
            disabled={atStart}
            onPress={() => setIndex((current) => Math.max(0, current - 1))}
            variant="secondary"
          >
            <Text>הקודם</Text>
          </Button>
          <Button
            className="flex-1"
            onPress={() => {
              if (atEnd || total === 0) {
                router.back();
                return;
              }
              setIndex((current) => current + 1);
            }}
          >
            <Text>{atEnd || total === 0 ? "סיימתי" : "הבא"}</Text>
          </Button>
        </View>
      </View>
    </>
  );
}
