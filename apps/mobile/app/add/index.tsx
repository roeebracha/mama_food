import { useLibrary } from "@/components/library-provider";
import { Icon } from "@/components/ui/icon";
import { Notice } from "@/components/ui/notice";
import { Text } from "@/components/ui/text";
import { apiBaseUrl } from "@/lib/api/library";
import { getSupabase } from "@/lib/auth/client";
import { cardShadow, type ColorSchemeName } from "@/lib/design";
import { extractionService } from "@/lib/extraction/service";
import { compressForUpload, uploadJpeg } from "@/lib/images/upload";
import { createId } from "@/lib/ids";
import type { ExtractableSourceType } from "@mama/shared";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { Camera, Images, Smartphone, type LucideIcon } from "lucide-react-native";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import { Pressable, View } from "react-native";

type Choice = {
  title: string;
  body: string;
  source: "camera" | "library";
  sourceType: ExtractableSourceType;
  icon: LucideIcon;
};

const choices: Choice[] = [
  {
    title: "צילום במצלמה",
    body: "פתק בכתב יד, מחברת, או דף על השולחן.",
    source: "camera",
    sourceType: "handwritten",
    icon: Camera,
  },
  {
    title: "בחירה מהגלריה",
    body: "תמונה שכבר צילמתם.",
    source: "library",
    sourceType: "photo",
    icon: Images,
  },
  {
    title: "צילום מסך",
    body: "צילום מסך ששמרתם מוואטסאפ, מאינסטגרם או מטיקטוק.",
    source: "library",
    sourceType: "screenshot",
    icon: Smartphone,
  },
];

export default function AddRecipeScreen() {
  const router = useRouter();
  const { rememberPreview } = useLibrary();
  const { colorScheme } = useColorScheme();
  const scheme: ColorSchemeName = colorScheme === "dark" ? "dark" : "light";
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
      const session = (await getSupabase()?.auth.getSession())?.data.session;
      let path = `users/local/${imageId}.jpg`;
      if (apiBaseUrl() && session) {
        const bytes = await (await fetch(compressedUri)).arrayBuffer();
        path = await uploadJpeg({ token: session.access_token, bytes });
      }
      rememberPreview(path, compressedUri);
      const job = await extractionService.start({
        sourceType: choice.sourceType,
        imageRefs: [{ id: imageId, path }],
      });
      router.push({ pathname: "/add/processing", params: { jobId: job.id } });
    } catch {
      setError("לא הצלחנו לפתוח את התמונה. נסו שוב.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="bg-background flex-1 gap-4 px-5 py-5">
      <Text className="text-muted-foreground">
        בוחרים מאיפה מגיע המתכון. אנחנו מפענחים את התמונה, ואתם בודקים את הטיוטה לפני השמירה.
      </Text>
      {choices.map((choice) => (
        <Pressable
          key={choice.title}
          accessibilityLabel={`${choice.title}. ${choice.body}`}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy, busy }}
          className="bg-card border-border active:opacity-90 min-h-[76px] flex-row items-center gap-4 rounded-3xl border px-4 py-4"
          disabled={busy}
          onPress={() => void pick(choice)}
          style={cardShadow(scheme)}
        >
          <View className="bg-accent h-14 w-14 items-center justify-center rounded-2xl">
            <Icon as={choice.icon} className="text-accent-foreground" size={26} />
          </View>
          <View className="min-w-0 flex-1 gap-1">
            <Text className="font-heebo-bold text-xl">{choice.title}</Text>
            <Text className="text-muted-foreground">{choice.body}</Text>
          </View>
        </Pressable>
      ))}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </View>
  );
}
