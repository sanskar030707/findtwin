import { getStats, getWaitingCodes } from "@/lib/store";
import TwinFinderApp from "@/components/TwinFinderApp";
import type { WaitingCodeItem } from "@/lib/validation";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let initialStats = {
    totalSubmissions: 0,
    uniqueCodes: 0,
    matchedCodes: 0,
    waitingCodes: 0,
    storageMode: "local" as "supabase" | "local",
  };
  let initialWaiting: WaitingCodeItem[] = [];

  try {
    [initialStats, initialWaiting] = await Promise.all([
      getStats(),
      getWaitingCodes(80),
    ]);
  } catch (err) {
    console.error("Failed to fetch initial data:", err);
  }

  return (
    <TwinFinderApp
      initialStats={initialStats}
      initialWaiting={initialWaiting}
    />
  );
}
