import { CategoryTile } from "@/components/category-tile";
import { useLibrary } from "@/components/library-provider";
import { MAMA_DELAY_MS } from "@/components/mama";
import { MamaSlot } from "@/components/mama-slot";
import { SearchBar } from "@/components/search-bar";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Text } from "@/components/ui/text";
import { Wash } from "@/components/wash";
import { greeting } from "@/lib/greeting";
import { MAMA_DOCK_CLEARANCE } from "@/lib/mama-stage";
import { Link, useRouter } from "expo-router";
import { Plus } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Home is a category picker (Design System: HomeScreen): greeting, search, then the categories. */
export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { ready, loadFailed, reload, categories } = useLibrary();
  const [query, setQuery] = useState("");
  const sorted = useMemo(
    () => [...categories].sort((left, right) => left.sortOrder - right.sortOrder),
    [categories],
  );

  const openRecipes = (params: { q?: string; category?: string }) =>
    router.push({ pathname: "/recipes", params: { ...params, at: String(Date.now()) } });

  return (
    <View className="bg-background flex-1">
      <Wash />
      <ScrollView
        contentContainerClassName="gap-5 px-5"
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: MAMA_DOCK_CLEARANCE }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-row items-center justify-between">
          <ThemeToggle />
          <Link href="/add" asChild>
            <IconButton accessibilityLabel="הוספת מתכון" icon={Plus} variant="ink" />
          </Link>
        </View>

        <View>
          <Text className="text-muted-foreground">{greeting(new Date().getHours())}</Text>
          <Text variant="display">מה מבשלים היום?</Text>
        </View>

        <SearchBar
          onChangeText={setQuery}
          onSubmit={(text) => {
            if (text.trim()) {
              openRecipes({ q: text.trim() });
            }
          }}
          value={query}
        />

        <View className="mt-2 flex-row items-center justify-between">
          <Text variant="title2">קטגוריות</Text>
          <Link href="/categories" asChild>
            <Button size="sm" variant="link">
              <Text>עריכה</Text>
            </Button>
          </Link>
        </View>

        {loadFailed ? (
          <View className="items-center gap-3 py-6">
            <MamaSlot size={160} state="system_error" />
            <Text className="text-center">אוי, לא הצלחתי להביא את הקטגוריות. ננסה שוב?</Text>
            <Button onPress={reload} variant="secondary">
              <Text>ננסה שוב</Text>
            </Button>
          </View>
        ) : !ready ? (
          <View className="items-center gap-2 py-6">
            <MamaSlot delayMs={MAMA_DELAY_MS} size={160} state="loading" />
          </View>
        ) : sorted.length === 0 ? (
          <View className="items-center gap-2 py-6">
            <MamaSlot size={160} state="empty" />
            <Text className="text-muted-foreground text-center">עוד אין קטגוריות. אפשר להוסיף אותן במסך הקטגוריות.</Text>
          </View>
        ) : (
          <View className="-m-2 flex-row flex-wrap">
            {sorted.map((category) => (
              <View key={category.id} className="w-1/2 p-2">
                <CategoryTile category={category} onPress={() => openRecipes({ category: category.id })} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
