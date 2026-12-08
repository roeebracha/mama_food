import { useAuth } from "@/components/auth-provider";
import { useLibrary } from "@/components/library-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { MAMA_DOCK_CLEARANCE } from "@/lib/mama-stage";
import { useState } from "react";
import { View } from "react-native";
import { ScrollView } from "react-native";

export default function CategoriesScreen() {
  const { categories, recipes, addCategory, renameCategory, deleteCategory } = useLibrary();
  const { signOut } = useAuth();
  const [name, setName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const sorted = [...categories].sort((left, right) => left.sortOrder - right.sortOrder);

  return (
    <ScrollView
      className="bg-background flex-1"
      contentContainerClassName="gap-4 px-4 pt-4"
      contentContainerStyle={{ paddingBottom: MAMA_DOCK_CLEARANCE }}
    >
      <Text className="text-muted-foreground">
        קטגוריה בשימוש לא נמחקת. אפשר לשנות לה שם.
      </Text>
      <View className="flex-row gap-2">
        <Input
          accessibilityLabel="שם קטגוריה חדשה"
          className="flex-1"
          onChangeText={setName}
          placeholder="קטגוריה חדשה"
          value={name}
        />
        <Button
          onPress={() => {
            void addCategory(name).then((added) => {
              setMessage(added ? null : "השם ריק, או שכבר יש קטגוריה כזו.");
              if (added) {
                setName("");
              }
            });
          }}
        >
          <Text>הוספה</Text>
        </Button>
      </View>
      {message ? <Text className="text-destructive">{message}</Text> : null}
      {sorted.map((category) => {
        const count = recipes.filter((recipe) => recipe.categoryIds.includes(category.id)).length;
        return (
          <CategoryRow
            key={category.id}
            count={count}
            name={category.name}
            onDelete={() => {
              void deleteCategory(category.id).then((removed) => {
                setMessage(removed ? null : "יש מתכונים בקטגוריה הזו, אז היא נשארת.");
              });
            }}
            onRename={(next) => renameCategory(category.id, next)}
          />
        );
      })}
      <Button onPress={() => void signOut()} variant="ghost">
        <Text>יציאה</Text>
      </Button>
    </ScrollView>
  );
}

function CategoryRow({
  name,
  count,
  onRename,
  onDelete,
}: {
  name: string;
  count: number;
  onRename: (name: string) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [confirming, setConfirming] = useState(false);

  return (
    <View className="bg-card border-border gap-3 rounded-xl border p-4">
      {editing ? (
        <Input onChangeText={setDraft} value={draft} />
      ) : (
        <Text className="font-sans-bold text-xl">{name}</Text>
      )}
      <Text className="text-muted-foreground">
        {count === 1 ? "מתכון אחד" : `${count} מתכונים`}
      </Text>
      <View className="flex-row gap-2">
        {editing ? (
          <Button
            className="flex-1"
            onPress={() => {
              onRename(draft);
              setEditing(false);
            }}
          >
            <Text>שמירה</Text>
          </Button>
        ) : (
          <Button
            className="flex-1"
            onPress={() => {
              setDraft(name);
              setEditing(true);
              setConfirming(false);
            }}
            variant="secondary"
          >
            <Text>שינוי שם</Text>
          </Button>
        )}
        <Button
          className="flex-1"
          disabled={count > 0}
          onPress={() => {
            if (count > 0) {
              return;
            }
            if (!confirming) {
              setConfirming(true);
              return;
            }
            onDelete();
          }}
          variant="ghost"
        >
          <Text>{confirming ? "למחוק?" : "מחיקה"}</Text>
        </Button>
      </View>
    </View>
  );
}
