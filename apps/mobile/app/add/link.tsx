import { useMamaScene } from "@/components/mama-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { extractionService } from "@/lib/extraction/service";
import { linkFromInput } from "@/lib/extraction/link-input";
import { addLinkErrorMessage } from "@/lib/extraction/start-error";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView } from "react-native";

// The cook pastes a link to a recipe page. The phone checks its shape and
// sends a `link` job; the server fetches and reads the page (ADR-026).
export default function AddLinkScreen() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useMamaScene({ placement: "hidden" });

  async function send() {
    if (busy) {
      return;
    }
    const link = linkFromInput(text);
    if (!link.ok) {
      setError(link.error);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const job = await extractionService.start({ sourceType: "link", sourceUrl: link.url });
      router.replace({ pathname: "/add/processing", params: { jobId: job.id } });
    } catch (caught: unknown) {
      setError(addLinkErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      className="bg-background flex-1"
      contentContainerClassName="gap-4 px-4 pb-12 pt-4"
      keyboardShouldPersistTaps="handled"
    >
      <Text>מעתיקים את הקישור לדף המתכון ומדביקים אותו כאן.</Text>
      <Input
        accessibilityLabel="קישור למתכון"
        autoCapitalize="none"
        autoComplete="url"
        autoCorrect={false}
        autoFocus
        editable={!busy}
        keyboardType="url"
        onChangeText={(next) => {
          setText(next);
          setError(null);
        }}
        onSubmitEditing={() => void send()}
        placeholder="https://"
        returnKeyType="go"
        textContentType="URL"
        value={text}
      />
      <Button disabled={busy} onPress={() => void send()} size="lg">
        <Text>{busy ? "שולחים…" : "לקרוא את המתכון"}</Text>
      </Button>
      {error ? <Text className="text-destructive">{error}</Text> : null}
    </ScrollView>
  );
}
