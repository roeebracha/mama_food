import { useLibrary } from "@/components/library-provider";
import { RecipeMark } from "@/components/recipe-mark";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { cardShadow, type ColorSchemeName } from "@/lib/design";
import { extractionService } from "@/lib/extraction/service";
import { createId } from "@/lib/ids";
import {
  emptyIngredient,
  emptyStep,
  formFromDraft,
  recipeFromForm,
  type ReviewForm,
} from "@/lib/save-recipe";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { AlertCircle } from "lucide-react-native";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import { Image, ScrollView, View } from "react-native";

export default function ReviewRecipeScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ jobId: string }>();
  const jobId = Array.isArray(params.jobId) ? params.jobId[0] : params.jobId;
  const { categories, addRecipe, previewFor } = useLibrary();
  const { colorScheme } = useColorScheme();
  const scheme: ColorSchemeName = colorScheme === "dark" ? "dark" : "light";
  const [form, setForm] = useState<ReviewForm | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!jobId) {
      return;
    }
    let cancelled = false;
    void extractionService.get(jobId).then((job) => {
      if (cancelled) {
        return;
      }
      if (!job || job.status !== "done" || !job.result) {
        setError("הטיוטה לא מוכנה. חזרו ובחרו תמונה מחדש.");
        return;
      }
      setForm(formFromDraft(job.result));
    });
    return () => {
      cancelled = true;
    };
  }, [jobId]);

  if (!form) {
    return (
      <View className="bg-background flex-1 justify-center px-5">
        {error ? (
          <EmptyState body={error} icon={AlertCircle} title="הטיוטה לא מוכנה" />
        ) : (
          <View accessibilityLabel="טוענים את הטיוטה" accessibilityState={{ busy: true }} className="gap-4">
            <Skeleton className="h-48 w-full rounded-3xl" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-2/3" />
            <Skeleton className="h-36 w-full rounded-3xl" />
          </View>
        )}
      </View>
    );
  }

  const preview = form.images[0] ? previewFor(form.images[0].path) : undefined;
  const sortedCategories = [...categories].sort((left, right) => left.sortOrder - right.sortOrder);

  function update(patch: Partial<ReviewForm>) {
    setForm((current) => (current ? { ...current, ...patch } : current));
  }

  function save() {
    const result = recipeFromForm(form!, createId("rec"), new Date().toISOString());
    if (!result.ok) {
      setError(result.error);
      return;
    }
    void addRecipe(result.recipe).then((saved) => {
      if (!saved) {
        setError("לא הצלחנו לשמור. נסו שוב.");
        return;
      }
      router.replace({ pathname: "/recipe/[id]", params: { id: saved.id } });
    });
  }

  return (
    <>
      <Stack.Screen options={{ title: "בדיקה ועריכה" }} />
      <ScrollView className="bg-background flex-1" contentContainerClassName="gap-6 px-5 pb-16 pt-4">
        {preview ? (
          <Image
            accessibilityIgnoresInvertColors
            accessibilityLabel="התמונה שנבחרה"
            source={{ uri: preview }}
            style={{ width: "100%", height: 200, borderRadius: 24 }}
          />
        ) : (
          <RecipeMark
            className="h-48 w-full rounded-3xl"
            id={form.images[0]?.id ?? "draft"}
            title={form.title || "מתכון"}
          />
        )}
        <Field label="שם המתכון">
          <Input
            accessibilityLabel="שם המתכון"
            onChangeText={(title) => update({ title })}
            value={form.title}
          />
        </Field>
        <Field label="מנות">
          <Input
            accessibilityLabel="מנות"
            keyboardType="number-pad"
            onChangeText={(servings) => update({ servings })}
            value={form.servings}
          />
        </Field>
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Field label="הכנה (דקות)">
              <Input
                accessibilityLabel="הכנה בדקות"
                keyboardType="number-pad"
                onChangeText={(prepTime) => update({ prepTime })}
                value={form.prepTime}
              />
            </Field>
          </View>
          <View className="flex-1">
            <Field label="בישול (דקות)">
              <Input
                accessibilityLabel="בישול בדקות"
                keyboardType="number-pad"
                onChangeText={(cookTime) => update({ cookTime })}
                value={form.cookTime}
              />
            </Field>
          </View>
        </View>
        <Field label="תגיות">
          <Input
            accessibilityLabel="תגיות"
            onChangeText={(value) => update({ tags: value.split(",") })}
            placeholder="מופרדות בפסיק"
            value={form.tags.join(",")}
          />
        </Field>
        <Field label="הערה">
          <Input
            accessibilityLabel="הערה"
            onChangeText={(notes) => update({ notes })}
            value={form.notes}
          />
        </Field>
        <View className="gap-2">
          <Text className="font-heebo-semibold">קטגוריה</Text>
          <View className="flex-row flex-wrap gap-2">
            {sortedCategories.map((category) => (
              <Chip
                key={category.id}
                label={category.name}
                onPress={() => update({ categoryId: category.id })}
                selected={form.categoryId === category.id}
              />
            ))}
          </View>
        </View>

        <View className="gap-3">
          <Text variant="h4">מצרכים</Text>
          {form.ingredients.map((ingredient, index) => (
            <View
              key={ingredient.id}
              className="bg-card border-border gap-2 rounded-3xl border p-4"
              style={cardShadow(scheme)}
            >
              <Input
                accessibilityLabel="שם המצרך"
                onChangeText={(name) => updateIngredient(index, { name })}
                placeholder="שם"
                value={ingredient.name}
              />
              <View className="flex-row gap-2">
                <Input
                  accessibilityLabel="כמות"
                  className="flex-1"
                  onChangeText={(quantity) => updateIngredient(index, { quantity })}
                  placeholder="כמות"
                  value={ingredient.quantity}
                />
                <Input
                  accessibilityLabel="יחידה"
                  className="flex-1"
                  onChangeText={(unit) => updateIngredient(index, { unit })}
                  placeholder="יחידה"
                  value={ingredient.unit}
                />
              </View>
              <Input
                accessibilityLabel="הערה למצרך"
                onChangeText={(note) => updateIngredient(index, { note })}
                placeholder="הערה"
                value={ingredient.note}
              />
              <Button
                accessibilityLabel="הסירו מצרך"
                onPress={() =>
                  update({ ingredients: form.ingredients.filter((row) => row.id !== ingredient.id) })
                }
                variant="ghost"
              >
                <Text>הסירו מצרך</Text>
              </Button>
            </View>
          ))}
          <Button
            accessibilityLabel="הוסיפו מצרך"
            onPress={() => update({ ingredients: [...form.ingredients, emptyIngredient()] })}
            variant="secondary"
          >
            <Text>הוסיפו מצרך</Text>
          </Button>
        </View>

        <View className="gap-3">
          <Text variant="h4">שלבים</Text>
          {form.steps.map((step, index) => (
            <View
              key={step.id}
              className="bg-card border-border gap-2 rounded-3xl border p-4"
              style={cardShadow(scheme)}
            >
              <Text className="text-muted-foreground">שלב {index + 1}</Text>
              <Input
                accessibilityLabel={`שלב ${index + 1}`}
                className="h-24 py-3"
                multiline
                onChangeText={(text) => updateStep(index, text)}
                textAlignVertical="top"
                value={step.text}
              />
              <View className="flex-row gap-2">
                <Button
                  accessibilityLabel="העברת השלב למעלה"
                  className="flex-1"
                  disabled={index === 0}
                  onPress={() => moveStep(index, -1)}
                  variant="secondary"
                >
                  <Text>למעלה</Text>
                </Button>
                <Button
                  accessibilityLabel="העברת השלב למטה"
                  className="flex-1"
                  disabled={index === form.steps.length - 1}
                  onPress={() => moveStep(index, 1)}
                  variant="secondary"
                >
                  <Text>למטה</Text>
                </Button>
              </View>
            </View>
          ))}
          <Button
            accessibilityLabel="הוסיפו שלב"
            onPress={() => update({ steps: [...form.steps, emptyStep()] })}
            variant="secondary"
          >
            <Text>הוסיפו שלב</Text>
          </Button>
        </View>

        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button accessibilityLabel="שמרו מתכון" onPress={save} size="lg">
          <Text>שמרו מתכון</Text>
        </Button>
      </ScrollView>
    </>
  );

  function updateIngredient(index: number, patch: Partial<ReviewForm["ingredients"][number]>) {
    update({
      ingredients: form!.ingredients.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...patch } : row,
      ),
    });
  }

  function updateStep(index: number, text: string) {
    update({
      steps: form!.steps.map((step, stepIndex) => (stepIndex === index ? { ...step, text } : step)),
    });
  }

  function moveStep(index: number, direction: -1 | 1) {
    const next = [...form!.steps];
    const target = index + direction;
    const current = next[index];
    const swap = next[target];
    if (!current || !swap) {
      return;
    }
    next[index] = swap;
    next[target] = current;
    update({ steps: next });
  }
}
