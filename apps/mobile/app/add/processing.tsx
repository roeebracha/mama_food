import { useMamaScene } from "@/components/mama-provider";
import { MamaSlot } from "@/components/mama-slot";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { extractionService } from "@/lib/extraction/service";
import { extractionState, mamaLook } from "@/lib/mama-state-machine";
import type { ExtractionJob, ExtractionStatus } from "@mama/shared";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

// Mama's lines: first person, feminine (design/README.md, Content fundamentals).
// A link job reads a page, not a photo, and she says so.
const statusCopy: Record<"photo" | "page", Record<ExtractionStatus, string>> = {
  photo: {
    queued: "התמונה בתור, עוד רגע אני מתחילה.",
    processing: "קוראת את המתכון…",
    done: "הטיוטה מוכנה.",
    failed: "לא הצלחתי לקרוא את התמונה.",
  },
  page: {
    queued: "הדף בתור, עוד רגע אני מתחילה.",
    processing: "קוראת את הדף…",
    done: "הטיוטה מוכנה.",
    failed: "לא הצלחתי לקרוא את הדף.",
  },
};

export default function ProcessingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ jobId: string }>();
  const jobId = Array.isArray(params.jobId) ? params.jobId[0] : params.jobId;
  const [job, setJob] = useState<ExtractionJob | null>(null);
  // When this screen first saw the job processing, and the time of the last poll: Mama
  // tastes once reading runs long (EXTRACTION_FINISHING_AFTER_MS).
  const [processingSince, setProcessingSince] = useState<number | null>(null);
  const [polledAt, setPolledAt] = useState(0);
  useMamaScene({ placement: "hidden" });

  useEffect(() => {
    if (!jobId) {
      return;
    }
    let cancelled = false;
    const tick = () => {
      void extractionService.get(jobId).then((next) => {
        if (cancelled) {
          return;
        }
        const at = Date.now();
        setJob(next);
        setPolledAt(at);
        if (next?.status === "processing") {
          setProcessingSince((since) => since ?? at);
        }
      });
    };
    tick();
    const timer = setInterval(tick, 300);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [jobId]);

  useEffect(() => {
    if (!jobId || job?.status !== "done") {
      return;
    }
    router.replace({ pathname: "/add/review", params: { jobId } });
  }, [job?.status, jobId, router]);

  const status = job?.status ?? "queued";
  const fromPage = job?.sourceType === "link";
  const copy = statusCopy[fromPage ? "page" : "photo"];
  const mamaState = extractionState({
    status,
    fromPage,
    processingForMs: processingSince === null ? 0 : polledAt - processingSince,
  });

  return (
    <>
      <Stack.Screen options={{ title: "מפענחים" }} />
      <View className="bg-background flex-1 items-center justify-center gap-4 px-8">
        <MamaSlot size={180} state={mamaState} />
        <Text className="text-center" variant="title2">
          {status === "processing" && mamaState === "extracting.finishing" ? mamaLook(mamaState).line : copy[status]}
        </Text>
        {status === "failed" ? (
          <>
            <Text className="text-muted-foreground text-center">{job?.error}</Text>
            <Button onPress={() => router.back()} variant="secondary">
              <Text>{fromPage ? "נסו קישור אחר" : "נסו תמונה אחרת"}</Text>
            </Button>
          </>
        ) : (
          <Text className="text-muted-foreground text-center">
            המסך מתעדכן לבד כשהטיוטה מוכנה. הפענוח רץ בשרת, לא בטלפון.
          </Text>
        )}
      </View>
    </>
  );
}
