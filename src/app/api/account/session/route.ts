import { getAccountPanelState, viewBelongsToSession } from "@/lib/account-panel-state";
import { VIEW_HEADER } from "@/lib/account-session-guard";

/** Per request, never cached (it depends on the session cookie). */
export const dynamic = "force-dynamic";

/**
 * The current session's state for the page guard (lib/account-session-guard.ts), and whether the page asking
 * was rendered for this very session (`match`). Only a state name and a boolean: never a token, email or id.
 * Read-only; LOAD_FAILED answers 503 so the guard keeps personal data hidden.
 */
export async function GET(request: Request) {
  const state = await getAccountPanelState();
  const match = state === "LOAD_FAILED" ? false : await viewBelongsToSession(request.headers.get(VIEW_HEADER));
  return Response.json(
    { state, match },
    {
      status: state === "LOAD_FAILED" ? 503 : 200,
      headers: { "Cache-Control": "private, no-cache, no-store", Vary: "Cookie" },
    },
  );
}
