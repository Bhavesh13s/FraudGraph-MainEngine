import App from "@/components/App";
import { buildLandingStats } from "@/lib/landing";
import { loadEval } from "@/lib/evalData";

// Evaluation headline numbers for the public landing page. Resolved on the server from the
// committed evaluation artifact (no auth-guarded API call is needed before sign-in).
export default function Page() {
  return <App landingStats={buildLandingStats(loadEval())} />;
}
