import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { cardShadow, type ColorSchemeName } from "@/lib/design";
import { extractionService } from "@/lib/extraction/service";
import { THEME } from "@/lib/theme";
import type { ExtractionJob, ExtractionStatus } from "@mama/shared";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { AlertCircle } from "lucide-react-native";
import { useColorScheme } from "nativewind";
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
  const { colorScheme } = useColorScheme();
  const scheme: ColorSchemeName = colorScheme === "dark" ? "dark" : "light";

  useEffect(() => {
    if (!jobId) {
      return;
    }
    let cancelled = false;
    const tick = () => {
      void extractionService.get(jobId).then((next) => {
        if (!cancelled) {
          setJob(next);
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

  return (
    <>
      <Stack.Screen options={{ title: "מפענחים" }} />
      <View className="bg-background flex-1 justify-center px-5">
        <View
          className="bg-card border-border w-full rounded-3xl border px-5 py-8"
          style={cardShadow(scheme)}
        >
          {status === "failed" ? (
            <EmptyState
              action={
                <Button accessibilityLabel="נסו תמונה אחרת" onPress={() => router.back()} variant="secondary">
                  <Text>נסו תמונה אחרת</Text>
                </Button>
              }
              body={job?.error ?? "נסו תמונה אחרת."}
              icon={AlertCircle}
              title={statusCopy.failed}
            />
          ) : (
            <View
              accessibilityLabel={statusCopy[status]}
              accessibilityState={{ busy: true }}
              className="items-center gap-4"
            >
              <ActivityIndicator color={THEME[scheme].primary} size="large" />
              <Text className="text-center" variant="h3">
                {statusCopy[status]}
              </Text>
              <View className="w-full gap-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-2/3" />
              </View>
              <Text className="text-muted-foreground text-center">
                המסך מתעדכן לבד כשהטיוטה מוכנה. הפענוח רץ בשרת, לא בטלפון.
              </Text>
            </View>
          )}
        </View>
      </View>
    </>
  );
}
