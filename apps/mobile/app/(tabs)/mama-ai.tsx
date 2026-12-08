import { Mama } from "@/components/mama";
import { useMamaScene } from "@/components/mama-provider";
import { IconButton } from "@/components/ui/icon-button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { askMama, searchErrorMessage, SEARCH_UNAVAILABLE_MESSAGE } from "@/lib/api/search";
import { runWithLiveSession } from "@/lib/auth/live-session";
import { createId } from "@/lib/ids";
import { isThinking, reduceChat, siteName, STARTER_QUESTIONS, type ChatMessage } from "@/lib/mama-chat";
import { cn } from "@/lib/utils";
import type { SavedRecipeMatch, WebRecipe } from "@mama/shared";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowUp, BookOpen, Globe } from "lucide-react-native";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type ScrollViewInstance,
} from "react-native";

/**
 * Opened from the mamaAI tab, or from any screen with `mamaAiHref(question)`.
 * A `q` is asked as soon as the screen sees it; a new `at` asks it again.
 */
type MamaAiParams = { q?: string; at?: string };

export default function MamaAiScreen() {
  const params = useLocalSearchParams<MamaAiParams>();
  const [messages, dispatch] = useReducer(reduceChat, []);
  const [draft, setDraft] = useState("");
  const scroll = useRef<ScrollViewInstance>(null);
  const thinking = isThinking(messages);
  useMamaScene({ placement: "hidden" });

  const ask = useCallback((text: string) => {
    const question = text.trim();
    if (!question) {
      return;
    }
    const mamaId = createId("mama");
    dispatch({ type: "ask", cookId: createId("cook"), mamaId, text: question });
    void runWithLiveSession((token) => askMama(token, question))
      .then((result) => {
        dispatch(
          result
            ? { type: "answered", mamaId, result }
            : { type: "failed", mamaId, message: SEARCH_UNAVAILABLE_MESSAGE },
        );
      })
      .catch((error: unknown) => {
        dispatch({ type: "failed", mamaId, message: searchErrorMessage(error) });
      });
  }, []);

  useEffect(() => {
    if (params.q) {
      ask(params.q);
    }
    // Only a new question from another screen asks again, not a re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.q, params.at]);

  const send = () => {
    if (thinking) {
      return;
    }
    ask(draft);
    setDraft("");
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      className="bg-background flex-1"
    >
      <ScrollView
        ref={scroll}
        contentContainerClassName={cn("gap-3 px-4 py-4", messages.length === 0 && "flex-1")}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
      >
        {messages.length === 0 ? (
          <EmptyChat onPick={ask} />
        ) : (
          messages.map((message) => <Bubble key={message.id} message={message} />)
        )}
      </ScrollView>

      <View className="border-border bg-background flex-row items-end gap-2 border-t px-4 pb-3 pt-2">
        <TextInput
          accessibilityLabel="שאלה למאמא"
          className="bg-card border-border text-foreground font-sans text-body placeholder:text-muted-foreground max-h-32 min-h-touch flex-1 rounded-sheet border px-5 py-3"
          multiline
          onChangeText={setDraft}
          placeholder="מה יש לך במקרר?"
          textAlign="right"
          value={draft}
        />
        <IconButton
          accessibilityLabel="שליחה"
          accessibilityState={{ disabled: thinking || draft.trim().length === 0 }}
          className={cn((thinking || draft.trim().length === 0) && "opacity-40")}
          disabled={thinking || draft.trim().length === 0}
          icon={ArrowUp}
          onPress={send}
          variant="ink"
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function EmptyChat({ onPick }: { onPick: (question: string) => void }) {
  return (
    <View className="flex-1 items-center justify-center gap-3 px-4">
      <Mama pose="read" size={160} />
      <Text className="text-center" variant="title2">
        מה נבשל היום?
      </Text>
      <Text className="text-muted-foreground text-center">
        ספרו לי מה יש לכם בבית, ואמצא מתכון מהמתכונים שלכם או רעיון חדש.
      </Text>
      <View className="w-full gap-2 pt-2">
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
    </View>
  );
}

/**
 * A chat bubble. The screen is RTL, so `self-start` is the right edge: Mama
 * answers from the right and the cook writes from the left, as in a Hebrew
 * messaging app.
 */
function Bubble({ message }: { message: ChatMessage }) {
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
        <Mama delayMs={0} pose="stir" size={40} />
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
            <SavedRecipeRow key={recipe.recipeId} recipe={recipe} />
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

function SavedRecipeRow({ recipe }: { recipe: SavedRecipeMatch }) {
  const missing = recipe.missingIngredients;
  return (
    <Pressable
      accessibilityHint="פותח את המתכון"
      accessibilityRole="button"
      className="bg-secondary min-h-touch flex-row items-center gap-3 rounded-md px-3 py-2 active:opacity-80"
      onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: recipe.recipeId } })}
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
