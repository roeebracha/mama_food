import { useLibrary } from "@/components/library-provider";
import { Text } from "@/components/ui/text";
import { apiBaseUrl } from "@/lib/api/library";
import { runWithLiveSession } from "@/lib/auth/live-session";
import { SESSION_EXPIRED_MESSAGE } from "@/lib/auth/sign-in-failure";
import { extractionService } from "@/lib/extraction/service";
import { addPhotoErrorMessage } from "@/lib/extraction/start-error";
import { compressForUpload, uploadJpeg } from "@/lib/images/upload";
import { createId } from "@/lib/ids";
import type { ExtractableSourceType } from "@mama/shared";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

type Choice = {
  title: string;
  body: string;
  source: "camera" | "library";
  sourceType: ExtractableSourceType;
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
  const { rememberPreview } = useLibrary();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
      const imageId = createId("img");
      const compressedUri = await compressForUpload(asset.uri);
      let path = `users/local/${imageId}.jpg`;
      if (apiBaseUrl()) {
        const bytes = await (await fetch(compressedUri)).arrayBuffer();
        const uploaded = await runWithLiveSession((token) => uploadJpeg({ token, bytes }));
        if (!uploaded) {
          setError(SESSION_EXPIRED_MESSAGE);
          return;
        }
        path = uploaded;
      }
      rememberPreview(path, compressedUri);
      const job = await extractionService.start({
        sourceType: choice.sourceType,
        imageRefs: [{ id: imageId, path }],
      });
      router.push({ pathname: "/add/processing", params: { jobId: job.id } });
    } catch (error: unknown) {
      setError(addPhotoErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="bg-background flex-1 gap-3 px-4 py-4">
      <Text className="text-muted-foreground">
        בוחרים תמונה. הפענוח רץ כעבודה עם סטטוס, לא כקריאה למודל מהטלפון.
      </Text>
      {choices.map((choice) => (
        <Pressable
          key={choice.title}
          accessibilityRole="button"
          className="bg-card border-border active:opacity-90 rounded-2xl border px-5 py-5"
          disabled={busy}
          onPress={() => void pick(choice)}
        >
          <Text className="font-heebo-bold text-xl">{choice.title}</Text>
          <Text className="text-muted-foreground mt-1">{choice.body}</Text>
        </Pressable>
      ))}
      {error ? <Text className="text-destructive">{error}</Text> : null}
    </View>
  );
}
