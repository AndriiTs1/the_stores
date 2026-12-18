import { checkAccountView } from "@/lib/account-panel-state";
import { VIEW_HEADER } from "@/lib/account-session-guard";

/** Per request, never cached (it depends on the session cookie). */
export const dynamic = "force-dynamic";

/**
 * The current session's state for the page guard (lib/account-session-guard.ts), and whether the page asking
 * was rendered for this very session (`match`). Only a state name and a boolean: never a token, email or id.
 * Never extends the session (a read without refresh); Better Auth still removes a session that has expired.
 * LOAD_FAILED answers 503 so the guard keeps personal data hidden.
 */
export async function GET(request: Request) {
  const { state, match } = await checkAccountView(request.headers.get(VIEW_HEADER));
  return Response.json(
    { state, match: state === "LOAD_FAILED" ? false : match },
    {
      status: state === "LOAD_FAILED" ? 503 : 200,
      headers: { "Cache-Control": "private, no-cache, no-store", Vary: "Cookie" },
    },
  );
}
