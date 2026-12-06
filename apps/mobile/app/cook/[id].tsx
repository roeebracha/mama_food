import { PlaceholderScreen } from "@/components/placeholder-screen";
import { useLocalSearchParams } from "expo-router";

export default function CookScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return (
    <PlaceholderScreen
      body={`מצב בישול, צעד אחרי צעד, עם מסך שנשאר דולק. מזהה: ${id ?? ""}`}
      title="מצב בישול"
    />
  );
}
