import { Mama } from "@/components/mama";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Text } from "@/components/ui/text";
import { MAMA_MIN_SIZE } from "@/lib/mama-stage";
import { siteName, STARTER_QUESTIONS, type ChatMessage } from "@/lib/mama-chat";
import { cn } from "@/lib/utils";
import type { SavedRecipeMatch, WebRecipe } from "@mama/shared";
import { router } from "expo-router";
import { ArrowUp, BookOpen, Globe } from "lucide-react-native";
import { useState } from "react";
import { Linking, Pressable, TextInput, View } from "react-native";

/**
 * The pieces of a conversation with Mama, shared by the mamaAI tab and the bubble by
 * the dock. Where the dock's Mama is on screen she shows that she is thinking herself,
 * so the bubble passes `thinkingMama={false}` and the screen keeps one Mama (ADR-025).
 */

/**
 * A chat bubble. The app is RTL, so `self-start` is the right edge: Mama answers from
 * the right and the cook writes from the left, as in a Hebrew messaging app.
 */
export function ChatMessageView({
  message,
  thinkingMama = true,
  onOpenRecipe,
}: {
  message: ChatMessage;
  thinkingMama?: boolean;
  /** Called before a saved recipe opens, so a bubble can close first. */
  onOpenRecipe?: () => void;
}) {
  if (message.role === "cook") {
    return (
      <View className="bg-primary max-w-[85%] self-end rounded-lg rounded-ee-sm px-4 py-3">
        <Text className="text-primary-foreground">{message.text}</Text>
      </View>
    );
  }
  if (message.status === "thinking") {
    return (
      <View
        accessibilityLabel="מאמא חושבת"
        accessibilityLiveRegion="polite"
        className="bg-card border-border flex-row items-center gap-2 self-start rounded-lg rounded-es-sm border px-3 py-2"
      >
        {thinkingMama ? <Mama delayMs={0} size={MAMA_MIN_SIZE} state="chatting" /> : null}
        <Text className="text-muted-foreground">מאמא חושבת…</Text>
      </View>
    );
  }
  if (message.status === "failed") {
    return (
      <View
        accessibilityLiveRegion="polite"
        className="bg-danger-soft max-w-[85%] self-start rounded-lg rounded-es-sm px-4 py-3"
      >
        <Text>{message.text}</Text>
      </View>
    );
  }
  return (
    <View
      accessibilityLiveRegion="polite"
      className="bg-card border-border w-[90%] gap-3 self-start rounded-lg rounded-es-sm border px-4 py-3"
    >
      <Text>{message.text}</Text>
      {message.savedRecipes.length > 0 ? (
        <View className="gap-2">
          <Text className="text-muted-foreground" variant="labelSm">
            מהמתכונים שלך
          </Text>
          {message.savedRecipes.map((recipe) => (
            <SavedRecipeRow key={recipe.recipeId} onOpen={onOpenRecipe} recipe={recipe} />
          ))}
        </View>
      ) : null}
      {message.webRecipes.length > 0 ? (
        <View className="gap-2">
          <Text className="text-muted-foreground" variant="labelSm">
            רעיונות חדשים מהרשת
          </Text>
          {message.webRecipes.map((recipe) => (
            <WebRecipeRow key={recipe.url} recipe={recipe} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function SavedRecipeRow({ recipe, onOpen }: { recipe: SavedRecipeMatch; onOpen?: () => void }) {
  const missing = recipe.missingIngredients;
  return (
    <Pressable
      accessibilityHint="פותח את המתכון"
      accessibilityRole="button"
      className="bg-secondary min-h-touch flex-row items-center gap-3 rounded-md px-3 py-2 active:opacity-80"
      onPress={() => {
        onOpen?.();
        router.push({ pathname: "/recipe/[id]", params: { id: recipe.recipeId } });
      }}
    >
      <Icon as={BookOpen} className="text-brand-ink" size={22} />
      <View className="flex-1">
        <Text className="font-sans-semibold">{recipe.title}</Text>
        <Text className="text-muted-foreground" variant="caption">
          {missing.length === 0 ? "יש לך את כל המצרכים" : `חסר: ${missing.join(", ")}`}
        </Text>
      </View>
    </Pressable>
  );
}

function WebRecipeRow({ recipe }: { recipe: WebRecipe }) {
  return (
    <Pressable
      accessibilityHint="פותח את המתכון בדפדפן"
      accessibilityRole="link"
      className="bg-secondary min-h-touch flex-row items-center gap-3 rounded-md px-3 py-2 active:opacity-80"
      onPress={() => void Linking.openURL(recipe.url)}
    >
      <Icon as={Globe} className="text-muted-foreground" size={22} />
      <View className="flex-1">
        <Text className="font-sans-semibold" numberOfLines={2}>
          {recipe.title}
        </Text>
        <Text className="text-muted-foreground" variant="caption">
          {siteName(recipe.url)}
        </Text>
      </View>
    </Pressable>
  );
}

/** Questions a cook can tap instead of typing. */
export function StarterQuestions({ onPick }: { onPick: (question: string) => void }) {
  return (
    <View className="w-full gap-2">
      {STARTER_QUESTIONS.map((question) => (
        <Pressable
          key={question}
          accessibilityRole="button"
          className="bg-secondary border-border min-h-touch justify-center rounded-lg border px-4 py-3 active:opacity-80"
          onPress={() => onPick(question)}
        >
          <Text>{question}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** The question field and its send button. It holds its own draft and clears it on send. */
export function ChatInput({
  thinking,
  onSend,
  onInput,
  className,
}: {
  thinking: boolean;
  onSend: (text: string) => void;
  /** Called when the cook types: the next input, which ends Mama's `oops` after a failed answer. */
  onInput?: () => void;
  className?: string;
}) {
  const [draft, setDraft] = useState("");
  const blocked = thinking || draft.trim().length === 0;
  const send = () => {
    if (blocked) {
      return;
    }
    onSend(draft);
    setDraft("");
  };
  return (
    <View className={cn("flex-row items-end gap-2", className)}>
      <TextInput
        accessibilityLabel="שאלה למאמא"
        className="bg-card border-border text-foreground font-sans text-body placeholder:text-muted-foreground max-h-32 min-h-touch flex-1 rounded-sheet border px-5 py-3"
        multiline
        onChangeText={(text) => {
          setDraft(text);
          onInput?.();
        }}
        placeholder="מה יש לך במקרר?"
        textAlign="right"
        value={draft}
      />
      <IconButton
        accessibilityLabel="שליחה"
        accessibilityState={{ disabled: blocked }}
        className={cn(blocked && "opacity-40")}
        disabled={blocked}
        icon={ArrowUp}
        onPress={send}
        variant="ink"
      />
    </View>
  );
}
