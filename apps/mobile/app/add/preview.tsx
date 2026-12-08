import { useLibrary } from "@/components/library-provider";
import { useMamaScene } from "@/components/mama-provider";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { apiBaseUrl } from "@/lib/api/library";
import { runWithLiveSession } from "@/lib/auth/live-session";
import { SESSION_EXPIRED_MESSAGE } from "@/lib/auth/sign-in-failure";
import { extractionService } from "@/lib/extraction/service";
import { addPhotoErrorMessage } from "@/lib/extraction/start-error";
import {
  compressForUpload,
  nextQuarterTurn,
  uploadJpeg,
  type QuarterTurns,
} from "@/lib/images/upload";
import { createId } from "@/lib/ids";
import { extractableSourceTypeSchema, type ExtractableSourceType } from "@mama/shared";
import { useLocalSearchParams, useRouter } from "expo-router";
import { RotateCw } from "lucide-react-native";
import { useState } from "react";
import { Image, ScrollView, View } from "react-native";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

// The cook sees the photo before it is sent and can turn it upright.
// The model reads a sideways or upside-down photo as a different recipe.
export default function PreviewScreen() {
  const router = useRouter();
  const { rememberPreview } = useLibrary();
  const params = useLocalSearchParams<{ uri: string; sourceType: string }>();
  const uri = firstParam(params.uri);
  const sourceType = extractableSourceTypeSchema.safeParse(firstParam(params.sourceType));
  const [quarterTurns, setQuarterTurns] = useState<QuarterTurns>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useMamaScene({ placement: "hidden" });

  if (!uri || !sourceType.success) {
    return (
      <View className="bg-background flex-1 items-center justify-center gap-4 px-8">
        <Text className="text-center">לא מצאנו את התמונה.</Text>
        <Button onPress={() => router.back()} variant="secondary">
          <Text>חזרה</Text>
        </Button>
      </View>
    );
  }

  async function send(photoUri: string, type: ExtractableSourceType) {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const imageId = createId("img");
      const compressedUri = await compressForUpload(photoUri, { quarterTurns });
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
        sourceType: type,
        imageRefs: [{ id: imageId, path }],
      });
      router.replace({ pathname: "/add/processing", params: { jobId: job.id } });
    } catch (caught: unknown) {
      setError(addPhotoErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView className="bg-background flex-1" contentContainerClassName="gap-4 px-4 pb-12 pt-4">
      <Text>
        המתכון צריך להיות ישר, כמו שקוראים אותו. אם הוא על הצד או הפוך, סובבו עד שהוא ישר.
      </Text>
      {/* A square frame: a contained image turned by a quarter still fits inside it. */}
      <View className="bg-muted rounded-tile aspect-square w-full items-center justify-center overflow-hidden">
        <Image
          accessibilityIgnoresInvertColors
          accessibilityLabel="התמונה שנבחרה"
          resizeMode="contain"
          source={{ uri }}
          style={{
            width: "100%",
            height: "100%",
            transform: [{ rotate: `${quarterTurns * 90}deg` }],
          }}
        />
      </View>
      <Button
        disabled={busy}
        onPress={() => setQuarterTurns((turns) => nextQuarterTurn(turns))}
        size="lg"
        variant="outline"
      >
        <Icon as={RotateCw} />
        <Text>סובבו</Text>
      </Button>
      <Button disabled={busy} onPress={() => void send(uri, sourceType.data)} size="lg">
        <Text>{busy ? "שולחים…" : "המתכון ישר, אפשר לקרוא"}</Text>
      </Button>
      {error ? <Text className="text-destructive">{error}</Text> : null}
    </ScrollView>
  );
}
