import { NextResponse, type NextRequest } from "next/server";
import { rescheduleTaskAction } from "@/app/actions/tasks";
import { safeReturnTo } from "@/lib/return-to";
import { requestOrigin } from "@/lib/supabase/route";
import { toDateKey } from "@/lib/utils";

/**
 * Native form fallback for "Add another today". With JavaScript the Home
 * button still runs optimistically; without script this moves the chosen task
 * to today and returns to Home with it pinned in the list.
 */
export async function POST(request: NextRequest) {
  const origin = requestOrigin(request);
  const form = await request.formData();
  const returnTo = safeReturnTo(form.get("returnTo"), "/app");
  const addedTaskId = String(form.get("addedTaskId") ?? "");
  const rescheduleTaskId = String(form.get("rescheduleTaskId") ?? "");

  if (rescheduleTaskId) {
    const result = await rescheduleTaskAction(
      rescheduleTaskId,
      toDateKey(new Date()),
    );
    if (result?.error) {
      const errorUrl = new URL(returnTo, origin);
      errorUrl.searchParams.set("completionError", result.error);
      return NextResponse.redirect(errorUrl, 303);
    }
  }

  const target = new URL(returnTo, origin);
  if (addedTaskId) target.searchParams.set("added", addedTaskId);
  return NextResponse.redirect(target, 303);
}
