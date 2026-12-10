import { useMamaScene } from "@/components/mama-provider";
import { Text } from "@/components/ui/text";
import { addPhotoErrorMessage } from "@/lib/extraction/start-error";
import type { ImageSourceType } from "@mama/shared";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

type Choice = {
  title: string;
  body: string;
  source: "camera" | "library";
  sourceType: ImageSourceType;
};

const choices: Choice[] = [
  {
    title: "צילום במצלמה",
    body: "פתק בכתב יד, מחברת, או דף על השולחן.",
    source: "camera",
    sourceType: "handwritten",
  },
  {
    title: "בחירה מהגלריה",
    body: "תמונה שכבר צילמתם.",
    source: "library",
    sourceType: "photo",
  },
  {
    title: "צילום מסך",
    body: "צילום מסך ששמרתם מוואטסאפ, מאינסטגרם או מטיקטוק.",
    source: "library",
    sourceType: "screenshot",
  },
];

export default function AddRecipeScreen() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useMamaScene({ placement: "hidden" });

  async function pick(choice: Choice) {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const permission =
        choice.source === "camera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError(
          choice.source === "camera"
            ? "אין הרשאה למצלמה. אפשר לבחור תמונה מהגלריה."
            : "אין הרשאה לתמונות.",
        );
        return;
      }
      const result =
        choice.source === "camera"
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8 })
          : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
      if (result.canceled) {
        return;
      }
      const asset = result.assets[0];
      if (!asset) {
        return;
      }
      router.push({
        pathname: "/add/preview",
        params: { uri: asset.uri, sourceType: choice.sourceType },
      });
    } catch (error: unknown) {
      setError(addPhotoErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="bg-background flex-1 gap-3 px-4 py-4">
      <Text className="text-muted-foreground">
        בוחרים תמונה או מדביקים קישור. הפענוח רץ בשרת, לא בטלפון.
      </Text>
      {choices.map((choice) => (
        <Pressable
          key={choice.title}
          accessibilityRole="button"
          className="bg-card border-border active:opacity-90 rounded-2xl border px-5 py-5"
          disabled={busy}
          onPress={() => void pick(choice)}
        >
          <Text className="font-sans-bold text-xl">{choice.title}</Text>
          <Text className="text-muted-foreground mt-1">{choice.body}</Text>
        </Pressable>
      ))}
      <Pressable
        accessibilityRole="button"
        className="bg-card border-border active:opacity-90 rounded-2xl border px-5 py-5"
        disabled={busy}
        onPress={() => router.push("/add/link")}
      >
        <Text className="font-sans-bold text-xl">הדבקת קישור</Text>
        <Text className="text-muted-foreground mt-1">קישור לאתר מתכונים או לכתבה. אני קוראת את הדף.</Text>
      </Pressable>
      {error ? <Text className="text-destructive">{error}</Text> : null}
    </View>
  );
}
