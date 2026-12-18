import { recordPageView } from "@/lib/services/analytics.service";

// Receives the page-view beacon from PageViewTracker. It always answers 204:
// the browser never reads the response, and recordPageView swallows its own
// errors so tracking can never affect the page.
export async function POST(request) {
  let payload = null;
  try {
    payload = await request.json();
  } catch {
    // Not JSON: nothing to record.
  }

  if (payload) {
    await recordPageView(request, payload);
  }

  return new Response(null, { status: 204 });
}
