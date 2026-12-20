import { NextResponse, type NextRequest } from "next/server";
import { rescheduleTaskAction } from "@/app/actions/tasks";
import { safeReturnTo } from "@/lib/return-to";
import { requestOrigin } from "@/lib/supabase/route";

/**
 * Native form endpoint for moving a task to a specific date. It shares the
 * same permission, fixed-day and rhythm rules as the in-app move action, so
 * shared-device tablets can move tasks even without client JavaScript.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const origin = requestOrigin(request);
  const taskId = String(form.get("taskId") ?? "");
  const returnTo = safeReturnTo(form.get("returnTo"));
  const dateRaw = String(form.get("date") ?? "").trim();
  const result = await rescheduleTaskAction(
    taskId,
    dateRaw ? dateRaw : null,
  );

  if (result?.error) {
    const movePage = new URL(
      `/app/tasks/${encodeURIComponent(taskId)}/move`,
      origin,
    );
    movePage.searchParams.set("returnTo", returnTo);
    movePage.searchParams.set("error", result.error);
    return NextResponse.redirect(movePage, 303);
  }
  return NextResponse.redirect(new URL(returnTo, origin), 303);
}
