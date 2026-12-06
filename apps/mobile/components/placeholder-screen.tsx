import { EmptyState } from "@/components/ui/empty-state";
import { ChefHat } from "lucide-react-native";
import { View } from "react-native";

type PlaceholderScreenProps = {
  title: string;
  body: string;
};

export function PlaceholderScreen({ title, body }: PlaceholderScreenProps) {
  return (
    <View className="bg-background flex-1 justify-center">
      <EmptyState body={body} icon={ChefHat} title={title} />
    </View>
  );
}
