import { useMamaChat } from "@/components/mama-chat-provider";
import {
  ChatInput,
  ChatMessageView,
  StarterQuestions,
} from "@/components/mama-chat-thread";
import { IconButton } from "@/components/ui/icon-button";
import { Text } from "@/components/ui/text";
import type { BubbleLayout } from "@/lib/mama-stage";
import { Maximize2, X } from "lucide-react-native";
import { useRef } from "react";
import {
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

const FADE_MS = 160;
/**
 * The tail is a square turned 45°; half of it shows under the bubble. It has no outline,
 * because a border on two physical sides would flip in RTL on native.
 */
const TAIL_SIZE = 16;

/**
 * A quick question to Mama, in a speech bubble above the dock (ADR-025). It shows the
 * same thread as the mamaAI tab, so "continue in the full chat" only navigates. Mama
 * is not drawn in here: the dock is right under the tail, and she thinks there.
 */
export function MamaBubble({
  layout,
  onClose,
  onExpand,
  onInput,
}: {
  layout: BubbleLayout;
  onClose: () => void;
  onExpand: () => void;
  /** The cook typed in the field. */
  onInput?: () => void;
}) {
  const { messages, thinking, ask } = useMamaChat();
  const scroll = useRef<ScrollViewInstance>(null);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.anchor, { paddingBottom: layout.bottom }]}
    >
      <Animated.View
        accessibilityViewIsModal
        entering={FadeIn.duration(FADE_MS)}
        exiting={FadeOut.duration(FADE_MS)}
        style={{ width: layout.width, maxHeight: layout.maxHeight }}
      >
        {/* NativeWind styles a plain View; an Animated.View drops className on web. */}
        <View className="bg-card border-border rounded-tile shrink border shadow-lg shadow-black/15">
          <View className="flex-row items-center gap-1 pe-1 ps-5 pt-1">
            <Text accessibilityRole="header" className="flex-1" variant="label">
              לשאול את מאמא
            </Text>
            <IconButton
              accessibilityLabel="להמשך בשיחה המלאה"
              icon={Maximize2}
              onPress={onExpand}
              variant="ghost"
            />
            <IconButton
              accessibilityLabel="סגירה"
              icon={X}
              onPress={onClose}
              variant="ghost"
            />
          </View>
          <ScrollView
            ref={scroll}
            contentContainerClassName="gap-3 px-4 pb-2"
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() =>
              scroll.current?.scrollToEnd({ animated: true })
            }
            style={styles.thread}
          >
            {messages.length === 0 ? (
              <>
                <Text className="text-muted-foreground">
                  במה אפשר לעזור? ספרו לי מה יש בבית, או בחרו שאלה.
                </Text>
                <StarterQuestions onPick={ask} />
              </>
            ) : (
              messages.map((message) => (
                <ChatMessageView
                  key={message.id}
                  message={message}
                  onOpenRecipe={onClose}
                  thinkingMama={false}
                />
              ))
            )}
          </ScrollView>
          <ChatInput
            className="px-3 pb-3 pt-1"
            onInput={onInput}
            onSend={ask}
            thinking={thinking}
          />
          <View pointerEvents="none" style={styles.tailRow}>
            <View
              className="bg-card"
              style={[
                styles.tail,
                {
                  transform: [
                    { translateX: layout.tailX },
                    { rotate: "45deg" },
                  ],
                },
              ]}
            />
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // All four insets, so it is the same in RTL and LTR; the bubble is placed by padding and centring only.
  anchor: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  thread: { flexGrow: 0, flexShrink: 1 },
  // A full-width row under the card, centred, so the tail moves by transform like Mama's box.
  tailRow: {
    position: "absolute",
    bottom: -TAIL_SIZE / 2,
    right: 0,
    left: 0,
    height: TAIL_SIZE,
    alignItems: "center",
  },
  tail: { width: TAIL_SIZE, height: TAIL_SIZE },
});
