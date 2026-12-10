import { Mama } from "@/components/mama";
import { useMamaChat } from "@/components/mama-chat-provider";
import { ChatInput, ChatMessageView, StarterQuestions } from "@/components/mama-chat-thread";
import { useMamaScene } from "@/components/mama-provider";
import { Text } from "@/components/ui/text";
import { mamaLook } from "@/lib/mama-state-machine";
import { cn } from "@/lib/utils";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View, type ScrollViewInstance } from "react-native";

/**
 * Opened from the mamaAI tab, or from any screen with `mamaAiHref(question)`.
 * A `q` is asked as soon as the screen sees it; a new `at` asks it again. The thread
 * is the same one the bubble by the dock shows (MamaChatProvider).
 */
type MamaAiParams = { q?: string; at?: string };

export default function MamaAiScreen() {
  const params = useLocalSearchParams<MamaAiParams>();
  const { messages, thinking, ask } = useMamaChat();
  const scroll = useRef<ScrollViewInstance>(null);
  useMamaScene({ placement: "hidden" });

  useEffect(() => {
    if (params.q) {
      ask(params.q);
    }
    // Only a new question from another screen asks again, not a re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.q, params.at]);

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
          messages.map((message) => <ChatMessageView key={message.id} message={message} />)
        )}
      </ScrollView>

      <ChatInput className="border-border bg-background border-t px-4 pb-3 pt-2" onSend={ask} thinking={thinking} />
    </KeyboardAvoidingView>
  );
}

function EmptyChat({ onPick }: { onPick: (question: string) => void }) {
  return (
    <View className="flex-1 items-center justify-center gap-3 px-4">
      <Mama pose={mamaLook("idle").pose} size={160} />
      <Text className="text-center" variant="title2">
        מה נבשל היום?
      </Text>
      <Text className="text-muted-foreground text-center">
        ספרו לי מה יש לכם בבית, ואמצא מתכון מהמתכונים שלכם או רעיון חדש.
      </Text>
      <View className="w-full pt-2">
        <StarterQuestions onPick={onPick} />
      </View>
    </View>
  );
}
