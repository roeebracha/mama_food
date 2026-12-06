import { useLibrary } from "@/components/library-provider";
import { RecipeCard } from "@/components/recipe-card";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { filterRecipes, type RecipeLayout } from "@/lib/filter-recipes";
import { cn } from "@/lib/utils";
import { Link } from "expo-router";
import { LayoutGrid, List, Plus, Search, SearchX, UtensilsCrossed } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

export default function RecipesScreen() {
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [layout, setLayout] = useState<RecipeLayout>("list");
  const { ready, recipes, categories: storedCategories, previewFor } = useLibrary();

  const categories = useMemo(
    () => [...storedCategories].sort((left, right) => left.sortOrder - right.sortOrder),
    [storedCategories],
  );
  const results = useMemo(
    () => filterRecipes(recipes, query, categoryId),
    [recipes, query, categoryId],
  );
  const filtering = query.trim().length > 0 || categoryId !== null;

  return (
    <View className="bg-background flex-1">
      <View className="gap-3 px-5 pb-2 pt-3">
        <View className="bg-card border-border flex-row items-center rounded-2xl border px-3">
          <Icon as={Search} className="text-muted-foreground" size={20} />
          <Input
            accessibilityLabel="חיפוש מתכונים"
            className="dark:bg-transparent h-12 w-auto min-w-0 flex-1 border-0 bg-transparent px-2"
            onChangeText={setQuery}
            placeholder="חיפוש לפי שם, מצרך או תגית"
            value={query}
          />
        </View>
        <ScrollView
          horizontal
          contentContainerClassName="gap-2"
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
        >
          <Chip label="הכל" onPress={() => setCategoryId(null)} selected={categoryId === null} />
          {categories.map((category) => (
            <Chip
              key={category.id}
              label={category.name}
              onPress={() => setCategoryId(category.id)}
              selected={categoryId === category.id}
            />
          ))}
        </ScrollView>
        <View className="flex-row items-center justify-between">
          <Text className="text-muted-foreground text-sm">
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

      {!ready ? (
        <View
          accessibilityLabel="טוענים את המתכונים"
          accessibilityState={{ busy: true }}
          className="flex-1 gap-3 px-5"
        >
          <Skeleton className="h-24 w-full rounded-3xl" />
          <Skeleton className="h-24 w-full rounded-3xl" />
          <Skeleton className="h-24 w-full rounded-3xl" />
        </View>
      ) : results.length === 0 ? (
        <View className="flex-1 justify-center">
          <EmptyState
            action={
              filtering ? (
                <Button
                  accessibilityLabel="נקו את הסינון"
                  onPress={() => {
                    setQuery("");
                    setCategoryId(null);
                  }}
                  variant="secondary"
                >
                  <Text>נקו את הסינון</Text>
                </Button>
              ) : null
            }
            body={
              filtering
                ? "נסו מילה אחרת, או הציגו את כל הקטגוריות."
                : "כשתוסיפו מתכון הוא יופיע כאן, עם תמונה או אות פותחת."
            }
            icon={filtering ? SearchX : UtensilsCrossed}
            title={filtering ? "לא מצאנו מתכון כזה" : "עדיין אין כאן מתכונים"}
          />
        </View>
      ) : (
        <ScrollView contentContainerClassName="gap-3 px-5 pb-8">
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
            <View className="flex-row flex-wrap justify-between gap-y-3">
              {results.map((recipe) => (
                <View key={recipe.id} className="w-[48%]">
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
      <View className="border-border bg-background border-t px-5 pb-4 pt-3">
        <Link href="/add" asChild>
          <Button accessibilityLabel="הוספת מתכון" size="lg">
            <Icon as={Plus} size={20} />
            <Text>הוספת מתכון</Text>
          </Button>
        </Link>
      </View>
    </View>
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
      className={cn(
        "min-h-11 flex-row items-center gap-1 rounded-full px-3",
        selected && "bg-secondary",
      )}
      onPress={onPress}
    >
      <Icon
        as={icon}
        className={selected ? "text-primary" : "text-muted-foreground"}
        size={18}
      />
      <Text className="text-sm">{label}</Text>
    </Pressable>
  );
}
