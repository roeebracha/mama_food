import { useLibrary } from "@/components/library-provider";
import { useMamaReact, useMamaScene } from "@/components/mama-provider";
import { SourceLink } from "@/components/source-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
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
import { useEffect, useState, type ReactNode } from "react";
import { Image, Pressable, ScrollView, View } from "react-native";

export default function ReviewRecipeScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ jobId: string }>();
  const jobId = Array.isArray(params.jobId) ? params.jobId[0] : params.jobId;
  const { categories, recipes, addRecipe, previewFor } = useLibrary();
  const react = useMamaReact();
  const [form, setForm] = useState<ReviewForm | null>(null);
  const [error, setError] = useState<string | null>(null);
  useMamaScene({ placement: "hidden" });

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
        setError("הטיוטה לא מוכנה. חזרו והתחילו מחדש.");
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
      <View className="bg-background flex-1 items-center justify-center px-8">
        <Text className="text-center">{error ?? "טוענים את הטיוטה."}</Text>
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
    const firstRecipe = recipes.length === 0;
    void addRecipe(result.recipe).then((saved) => {
      if (!saved) {
        setError("לא הצלחנו לשמור. נסו שוב.");
        return;
      }
      react({ type: "recipe.saved", recipeId: saved.id, firstRecipe });
      router.replace({ pathname: "/recipe/[id]", params: { id: saved.id } });
    });
  }

  return (
    <>
      <Stack.Screen options={{ title: "בדיקה ועריכה" }} />
      <ScrollView className="bg-background flex-1" contentContainerClassName="gap-5 px-4 pb-12 pt-4">
        {preview ? (
          <Image
            accessibilityIgnoresInvertColors
            accessibilityLabel="התמונה שנבחרה"
            source={{ uri: preview }}
            style={{ width: "100%", height: 180, borderRadius: 16 }}
          />
        ) : null}
        {form.sourceUrl ? <SourceLink url={form.sourceUrl} /> : null}
        <Field label="שם המתכון">
          <Input onChangeText={(title) => update({ title })} value={form.title} />
        </Field>
        <Field label="מנות">
          <Input
            keyboardType="number-pad"
            onChangeText={(servings) => update({ servings })}
            value={form.servings}
          />
        </Field>
        <View className="flex-row gap-2">
          <View className="flex-1">
            <Field label="הכנה (דקות)">
              <Input
                keyboardType="number-pad"
                onChangeText={(prepTime) => update({ prepTime })}
                value={form.prepTime}
              />
            </Field>
          </View>
          <View className="flex-1">
            <Field label="בישול (דקות)">
              <Input
                keyboardType="number-pad"
                onChangeText={(cookTime) => update({ cookTime })}
                value={form.cookTime}
              />
            </Field>
          </View>
        </View>
        <Field label="תגיות">
          <Input
            onChangeText={(value) => update({ tags: value.split(",") })}
            placeholder="מופרדות בפסיק"
            value={form.tags.join(",")}
          />
        </Field>
        <Field label="הערה">
          <Input onChangeText={(notes) => update({ notes })} value={form.notes} />
        </Field>
        <View className="gap-2">
          <Text className="font-sans-bold">קטגוריה</Text>
          <View className="flex-row flex-wrap gap-2">
            {sortedCategories.map((category) => {
              const selected = form.categoryId === category.id;
              return (
                <Pressable
                  key={category.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  className={
                    selected ? "bg-primary rounded-full px-4 py-2" : "bg-secondary rounded-full px-4 py-2"
                  }
                  onPress={() => update({ categoryId: category.id })}
                >
                  <Text className={selected ? "text-primary-foreground" : undefined}>{category.name}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View className="gap-3">
          <Text className="font-sans-bold text-xl">מצרכים</Text>
          {form.ingredients.map((ingredient, index) => (
            <View key={ingredient.id} className="bg-card border-border gap-2 rounded-xl border p-3">
              <Input
                onChangeText={(name) => updateIngredient(index, { name })}
                placeholder="שם"
                value={ingredient.name}
              />
              <View className="flex-row gap-2">
                <Input
                  className="flex-1"
                  onChangeText={(quantity) => updateIngredient(index, { quantity })}
                  placeholder="כמות"
                  value={ingredient.quantity}
                />
                <Input
                  className="flex-1"
                  onChangeText={(unit) => updateIngredient(index, { unit })}
                  placeholder="יחידה"
                  value={ingredient.unit}
                />
              </View>
              <Input
                onChangeText={(note) => updateIngredient(index, { note })}
                placeholder="הערה"
                value={ingredient.note}
              />
              <Button
                onPress={() =>
                  update({ ingredients: form.ingredients.filter((row) => row.id !== ingredient.id) })
                }
                variant="ghost"
              >
                <Text>הסירו מצרך</Text>
              </Button>
            </View>
          ))}
          <Button onPress={() => update({ ingredients: [...form.ingredients, emptyIngredient()] })} variant="secondary">
            <Text>הוסיפו מצרך</Text>
          </Button>
        </View>

        <View className="gap-3">
          <Text className="font-sans-bold text-xl">שלבים</Text>
          {form.steps.map((step, index) => (
            <View key={step.id} className="gap-2">
              <Text className="text-muted-foreground">שלב {index + 1}</Text>
              <Input
                className="h-24 py-3"
                multiline
                onChangeText={(text) => updateStep(index, text)}
                textAlignVertical="top"
                value={step.text}
              />
              <View className="flex-row gap-2">
                <Button
                  className="flex-1"
                  disabled={index === 0}
                  onPress={() => moveStep(index, -1)}
                  variant="secondary"
                >
                  <Text>למעלה</Text>
                </Button>
                <Button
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
          <Button onPress={() => update({ steps: [...form.steps, emptyStep()] })} variant="secondary">
            <Text>הוסיפו שלב</Text>
          </Button>
        </View>

        {error ? <Text className="text-destructive">{error}</Text> : null}
        <Button onPress={save} size="lg">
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

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <Text className="font-sans-bold">{label}</Text>
      {children}
    </View>
  );
}
