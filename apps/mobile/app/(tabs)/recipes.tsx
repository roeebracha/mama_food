import { useLibrary } from "@/components/library-provider";
import { MAMA_DELAY_MS } from "@/components/mama";
import { useMamaScene } from "@/components/mama-provider";
import { MamaSlot } from "@/components/mama-slot";
import { RecipeCard } from "@/components/recipe-card";
import { SearchBar } from "@/components/search-bar";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { filterRecipes, type RecipeLayout } from "@/lib/filter-recipes";
import { MAMA_DOCK_CLEARANCE } from "@/lib/mama-stage";
import { Link, useLocalSearchParams } from "expo-router";
import { LayoutGrid, List } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

/** Home opens this tab with a search (`q`) or a category; `at` makes a repeat tap apply again. */
type RecipesParams = { q?: string; category?: string; at?: string };

export default function RecipesScreen() {
  const params = useLocalSearchParams<RecipesParams>();
  // A new `at` remounts the list, so its filters start from what Home sent.
  return (
    <RecipeList
      key={params.at ?? "tab"}
      initialCategoryId={params.category ?? null}
      initialQuery={params.q ?? ""}
    />
  );
}

function RecipeList({ initialQuery, initialCategoryId }: { initialQuery: string; initialCategoryId: string | null }) {
  const [query, setQuery] = useState(initialQuery);
  const [categoryId, setCategoryId] = useState<string | null>(initialCategoryId);
  const [layout, setLayout] = useState<RecipeLayout>("list");
  const { ready, loadFailed, reload, recipes, categories: storedCategories, previewFor } = useLibrary();

  const categories = useMemo(
    () => [...storedCategories].sort((left, right) => left.sortOrder - right.sortOrder),
    [storedCategories],
  );
  const results = useMemo(
    () => filterRecipes(recipes, query, categoryId),
    [recipes, query, categoryId],
  );
  const filtering = query.trim().length > 0 || categoryId !== null;
  const [addRowHeight, setAddRowHeight] = useState(0);
  useMamaScene({ placement: "dock", lift: addRowHeight });

  return (
    <View className="bg-background flex-1">
      <View className="gap-3 px-4 pb-2 pt-3">
        <SearchBar onChangeText={setQuery} value={query} />
        <ScrollView
          horizontal
          contentContainerClassName="gap-2"
          showsHorizontalScrollIndicator={false}
        >
          <CategoryChip
            label="הכל"
            onPress={() => setCategoryId(null)}
            selected={categoryId === null}
          />
          {categories.map((category) => (
            <CategoryChip
              key={category.id}
              label={category.name}
              onPress={() => setCategoryId(category.id)}
              selected={categoryId === category.id}
            />
          ))}
        </ScrollView>
        <View className="flex-row items-center justify-between">
          <Text className="text-muted-foreground text-caption">
            {results.length === 1 ? "מתכון אחד" : `${results.length} מתכונים`}
          </Text>
          <View className="flex-row gap-1">
            <LayoutButton
              icon={List}
              label="רשימה"
              onPress={() => setLayout("list")}
              selected={layout === "list"}
            />
            <LayoutButton
              icon={LayoutGrid}
              label="רשת"
              onPress={() => setLayout("grid")}
              selected={layout === "grid"}
            />
          </View>
        </View>
      </View>

      {loadFailed ? (
        <View className="flex-1 items-center justify-center gap-3 px-8">
          <MamaSlot size={160} state="system_error" />
          <Text className="text-center" variant="title2">
            לא הצלחתי להביא את המתכונים
          </Text>
          <Text className="text-muted-foreground text-center">אולי אין חיבור לאינטרנט. ננסה שוב?</Text>
          <Button onPress={reload} variant="secondary">
            <Text>ננסה שוב</Text>
          </Button>
        </View>
      ) : !ready ? (
        <View className="flex-1 items-center justify-center gap-2 px-8">
          <MamaSlot delayMs={MAMA_DELAY_MS} size={180} state="loading" />
          <Text className="text-muted-foreground text-center">רגע, אני מביאה את המתכונים…</Text>
        </View>
      ) : results.length === 0 ? (
        <View className="flex-1 items-center justify-center gap-3 px-8">
          <MamaSlot size={160} state={filtering ? "searching" : "coach"} />
          <Text className="text-center" variant="title2">
            {filtering ? "לא מצאנו מתכון כזה" : "עדיין אין מתכונים"}
          </Text>
          <Text className="text-muted-foreground text-center">
            {filtering
              ? "נסו מילה אחרת, או הציגו את כל הקטגוריות."
              : "כשתוסיפו מתכון הוא יופיע כאן."}
          </Text>
          {filtering ? (
            <Button
              onPress={() => {
                setQuery("");
                setCategoryId(null);
              }}
              variant="secondary"
            >
              <Text>נקו את הסינון</Text>
            </Button>
          ) : null}
        </View>
      ) : (
        <ScrollView contentContainerClassName="gap-3 px-4" contentContainerStyle={{ paddingBottom: MAMA_DOCK_CLEARANCE }}>
          {layout === "list" ? (
            results.map((recipe) => (
              <RecipeCard
                key={recipe.id}
                categories={categories}
                layout="list"
                previewUri={previewFor(recipe.originalImages[0]?.path ?? "")}
                recipe={recipe}
              />
            ))
          ) : (
            <View className="flex-row flex-wrap">
              {results.map((recipe) => (
                <View key={recipe.id} className="w-1/2 p-1">
                  <RecipeCard
                    categories={categories}
                    layout="grid"
                    previewUri={previewFor(recipe.originalImages[0]?.path ?? "")}
                    recipe={recipe}
                  />
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      )}
      <View className="px-4 pb-4 pt-2" onLayout={(event) => setAddRowHeight(event.nativeEvent.layout.height)}>
        <Link href="/add" asChild>
          <Button accessibilityLabel="הוספת מתכון" size="lg">
            <Text>הוספת מתכון</Text>
          </Button>
        </Link>
      </View>
    </View>
  );
}

function CategoryChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={
        selected
          ? "bg-primary rounded-full px-4 py-2"
          : "bg-secondary border-border rounded-full border px-4 py-2"
      }
      onPress={onPress}
    >
      <Text className={selected ? "text-primary-foreground font-sans-medium" : "font-sans-medium"}>
        {label}
      </Text>
    </Pressable>
  );
}

function LayoutButton({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon: typeof List;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={
        selected ? "bg-secondary flex-row items-center gap-1 rounded-full px-3 py-2" : "flex-row items-center gap-1 rounded-full px-3 py-2"
      }
      onPress={onPress}
    >
      <Icon as={icon} className={selected ? "text-foreground" : "text-muted-foreground"} size={18} />
      <Text className="text-caption">{label}</Text>
    </Pressable>
  );
}
