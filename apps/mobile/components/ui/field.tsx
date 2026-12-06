import { Text } from "@/components/ui/text";
import type { ReactNode } from "react";
import { View } from "react-native";

type FieldProps = {
  label: string;
  children: ReactNode;
};

function Field({ label, children }: FieldProps) {
  return (
    <View className="gap-2">
      <Text className="font-heebo-semibold">{label}</Text>
      {children}
    </View>
  );
}

export { Field };
export type { FieldProps };
