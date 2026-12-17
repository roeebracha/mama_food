import { useMamaScene } from "@/components/mama-provider";
import { MamaSlot } from "@/components/mama-slot";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { extractionFailureKind, retryRequest } from "@/lib/extraction/failure";
import { extractionService } from "@/lib/extraction/service";
import { addLinkErrorMessage, addPhotoErrorMessage } from "@/lib/extraction/start-error";
import {
  EXTRACTION_LONG_AFTER_MS,
  extractionState,
  mamaLook,
  msUntilLongWait,
} from "@/lib/mama-state-machine";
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

const POLL_MS = 300;
/** Polls in a row that must fail before the screen says the connection is lost (about a second). */
const CONNECTION_LOST_AFTER = 3;

export default function ProcessingScreen() {
  const params = useLocalSearchParams<{ jobId: string }>();
  const jobId = Array.isArray(params.jobId) ? params.jobId[0] : params.jobId;
  // Keyed by job, so a retry that starts a new job starts the screen's state over.
  return jobId ? <ProcessingJob key={jobId} jobId={jobId} /> : null;
}

function ProcessingJob({ jobId }: { jobId: string }) {
  const router = useRouter();
  const [job, setJob] = useState<ExtractionJob | null>(null);
  // When this screen first saw the job processing, which is when it opened if the job was
  // already running (the first poll is immediate). Mama tastes once reading runs long.
  const [processingSince, setProcessingSince] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [failedPolls, setFailedPolls] = useState(0);
  const [pollRound, setPollRound] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  useMamaScene({ placement: "hidden" });

  useEffect(() => {
    let cancelled = false;
    const tick = () => {
      void extractionService
        .get(jobId)
        .then((next) => {
          if (cancelled) {
            return;
          }
          const at = Date.now();
          setJob(next);
          setNow(at);
          setFailedPolls(0);
          if (next?.status === "processing") {
            setProcessingSince((since) => since ?? at);
          }
        })
        .catch(() => {
          // Offline, or the server is down. The job may be fine; keep polling and say so.
          if (!cancelled) {
            setFailedPolls((count) => count + 1);
          }
        });
    };
    tick();
    const timer = setInterval(tick, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [jobId, pollRound]);

  // Re-render exactly when the long wait begins, not on the next poll.
  const status = job?.status ?? "queued";
  useEffect(() => {
    const left = status === "processing" ? msUntilLongWait(processingSince, Date.now()) : null;
    if (processingSince === null || left === null || left === 0) {
      return;
    }
    const timer = setTimeout(
      // A timer can fire a hair early; never let that leave Mama reading for one more poll.
      () => setNow(Math.max(Date.now(), processingSince + EXTRACTION_LONG_AFTER_MS)),
      left,
    );
    return () => clearTimeout(timer);
  }, [status, processingSince]);

  useEffect(() => {
    if (job?.status !== "done") {
      return;
    }
    router.replace({ pathname: "/add/review", params: { jobId } });
  }, [job?.status, jobId, router]);

  const fromPage = job?.sourceType === "link";
  const copy = statusCopy[fromPage ? "page" : "photo"];
  const failureKind = status === "failed" ? extractionFailureKind(job?.error ?? null) : undefined;
  const connectionLost = failedPolls >= CONNECTION_LOST_AFTER;
  const mamaState = extractionState({
    status,
    fromPage,
    processingForMs: processingSince === null ? 0 : Math.max(0, now - processingSince),
    failureKind,
    connectionLost,
  });
  const oops = mamaState === "system_error";

  const retry = () => {
    const request = job ? retryRequest(job) : null;
    if (!request) {
      router.back();
      return;
    }
    setRetrying(true);
    setRetryError(null);
    extractionService
      .start(request)
      .then((next) => router.replace({ pathname: "/add/processing", params: { jobId: next.id } }))
      .catch((error: unknown) => {
        setRetryError(fromPage ? addLinkErrorMessage(error) : addPhotoErrorMessage(error));
        setRetrying(false);
      });
  };

  // Her line is the table's wherever the table says more than the status does.
  const title =
    oops || mamaState === "extracting.long" ? mamaLook(mamaState).line : copy[status];

  return (
    <>
      <Stack.Screen options={{ title: "מפענחים" }} />
      <View className="bg-background flex-1 items-center justify-center gap-4 px-8">
        <MamaSlot size={180} state={mamaState} />
        <Text className="text-center" variant="title2">
          {title}
        </Text>
        {connectionLost && status !== "failed" ? (
          <>
            <Text className="text-muted-foreground text-center">
              אין חיבור לשרת. הפענוח ממשיך שם, ואבדוק שוב.
            </Text>
            <Button onPress={() => setPollRound((round) => round + 1)} variant="secondary">
              <Text>ננסה שוב</Text>
            </Button>
          </>
        ) : status === "failed" ? (
          <>
            <Text className="text-muted-foreground text-center">{retryError ?? job?.error}</Text>
            {failureKind === "system" ? (
              <Button disabled={retrying} onPress={retry} variant="secondary">
                <Text>ננסה שוב</Text>
              </Button>
            ) : (
              <Button onPress={() => router.back()} variant="secondary">
                <Text>{fromPage ? "נסו קישור אחר" : "נסו תמונה אחרת"}</Text>
              </Button>
            )}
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
