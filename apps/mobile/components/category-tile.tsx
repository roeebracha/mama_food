import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { categoryStyle, type CategoryGlyph } from "@/lib/category-style";
import { colors, type CategoryColor } from "@/lib/design-tokens";
import { cn } from "@/lib/utils";
import type { Category } from "@mama/shared";
import {
  CookingPot,
  Croissant,
  Salad,
  Soup,
  Timer,
  Utensils,
  Wine,
  type LucideIcon,
} from "lucide-react-native";
import { useColorScheme } from "nativewind";
import { Pressable, View } from "react-native";

const GLYPHS: Record<CategoryGlyph, LucideIcon> = {
  "cooking-pot": CookingPot,
  wine: Wine,
  timer: Timer,
  croissant: Croissant,
  salad: Salad,
  soup: Soup,
  utensils: Utensils,
};

// Whole class names, so Tailwind sees them when it scans this file.
const SQUIRCLE: Record<CategoryColor, string> = {
  grandma: "bg-cat-grandma",
  shabbat: "bg-cat-shabbat",
  weekday: "bg-cat-weekday",
  baking: "bg-cat-baking",
  salads: "bg-cat-salads",
  soups: "bg-cat-soups",
};

type CategoryTileProps = {
  category: Pick<Category, "id" | "name">;
  onPress: () => void;
};

/**
 * A white tile with the category's colored squircle and its name (Design System: CategoryTile).
 * The glyph is decorative; the name carries the meaning and is the accessible label.
 */
export function CategoryTile({ category, onPress }: CategoryTileProps) {
  const { colorScheme } = useColorScheme();
  const { color, glyph } = categoryStyle(category);
  const glow = colors[colorScheme === "dark" ? "dark" : "light"][`cat-${color}`];

  return (
    <Pressable
      accessibilityLabel={category.name}
      accessibilityRole="button"
      className="bg-card rounded-tile min-h-[148px] flex-1 items-center justify-center gap-3 px-3 py-5 shadow-sm shadow-black/5 active:opacity-90"
      onPress={onPress}
    >
      <View
        className={cn("rounded-squircle h-16 w-16 items-center justify-center", SQUIRCLE[color])}
        style={{ boxShadow: `0px 10px 18px -8px ${glow}99` }}
      >
        <Icon as={GLYPHS[glyph]} className="text-card" size={30} strokeWidth={2.25} />
      </View>
      <Text className="text-center" numberOfLines={2} variant="title3">
        {category.name}
      </Text>
    </Pressable>
  );
}
