import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { extractionService } from "@/lib/extraction/service";
import type { ExtractionJob, ExtractionStatus } from "@mama/shared";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";

const statusCopy: Record<ExtractionStatus, string> = {
  queued: "התמונה בתור.",
  processing: "מפענחים את המתכון.",
  done: "הטיוטה מוכנה.",
  failed: "לא הצלחנו לפענח את התמונה.",
};

export default function ProcessingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ jobId: string }>();
  const jobId = Array.isArray(params.jobId) ? params.jobId[0] : params.jobId;
  const [job, setJob] = useState<ExtractionJob | null>(null);
  const [problem, setProblem] = useState<"missing" | "retry" | null>(null);

  useEffect(() => {
    if (!jobId) {
      return;
    }
    let cancelled = false;
    const tick = () => {
      void extractionService
        .get(jobId)
        .then((next) => {
          if (cancelled) {
            return;
          }
          if (!next) {
            setProblem("missing");
            return;
          }
          setProblem(null);
          setJob(next);
        })
        .catch(() => {
          if (!cancelled) {
            setProblem((current) => current ?? "retry");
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
  const heading = problem === "missing" ? "הטיוטה לא נמצאה." : statusCopy[status];
  const blocked = status === "failed" || problem === "missing";

  return (
    <>
      <Stack.Screen options={{ title: "מפענחים" }} />
      <View className="bg-background flex-1 items-center justify-center gap-4 px-8">
        {blocked ? null : <ActivityIndicator size="large" />}
        <Text className="text-center" variant="h3">
          {heading}
        </Text>
        {status === "failed" ? (
          <>
            <Text className="text-muted-foreground text-center">{job?.error}</Text>
            <Button onPress={() => router.back()} variant="secondary">
              <Text>נסו תמונה אחרת</Text>
            </Button>
          </>
        ) : problem === "missing" ? (
          <>
            <Text className="text-muted-foreground text-center">חזרו ובחרו תמונה מחדש.</Text>
            <Button onPress={() => router.back()} variant="secondary">
              <Text>נסו תמונה אחרת</Text>
            </Button>
          </>
        ) : (
          <>
            {problem === "retry" ? (
              <Text className="text-muted-foreground text-center">החיבור נקטע. ממשיכים לנסות.</Text>
            ) : null}
            <Text className="text-muted-foreground text-center">
              המסך מתעדכן לבד כשהטיוטה מוכנה. הפענוח רץ בשרת, לא בטלפון.
            </Text>
          </>
        )}
      </View>
    </>
  );
}
