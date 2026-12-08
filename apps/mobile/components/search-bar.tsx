import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { Search } from "lucide-react-native";
import { TextInput, View } from "react-native";

type SearchBarProps = {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit?: (text: string) => void;
  className?: string;
};

/** The 56pt search pill (Design System: SearchBar). It floats on the Home wash. */
export function SearchBar({ value, onChangeText, onSubmit, className }: SearchBarProps) {
  return (
    <View
      className={cn(
        "bg-card border-border h-14 flex-row items-center gap-3 rounded-full border px-5 shadow-md shadow-black/10",
        className
      )}
    >
      <Icon as={Search} className="text-muted-foreground" size={22} />
      <TextInput
        accessibilityLabel="חיפוש מתכונים"
        className="text-foreground font-sans text-body placeholder:text-muted-foreground h-full flex-1"
        onChangeText={onChangeText}
        onSubmitEditing={() => onSubmit?.(value)}
        placeholder="חיפוש לפי שם, מצרך או תגית"
        returnKeyType="search"
        value={value}
      />
    </View>
  );
}
