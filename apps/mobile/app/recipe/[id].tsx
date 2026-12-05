import { PlaceholderScreen } from "@/components/placeholder-screen";
import { useLocalSearchParams } from "expo-router";

export default function RecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return (
    <PlaceholderScreen
      body={`תצוגת המתכון, התמונה המקורית ומצב הבישול ייבנו כאן. מזהה: ${id ?? ""}`}
      title="מתכון"
    />
  );
}
