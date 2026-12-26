import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { completeTaskAction } from "@/app/actions/tasks";
import { requestOrigin } from "@/lib/supabase/route";

function safeReturnTo(value: FormDataEntryValue | null) {
  const raw = typeof value === "string" ? value : "/app";
  return raw.startsWith("/app") && !raw.startsWith("//") ? raw : "/app";
}

function withError(returnTo: string, error: string, origin: string) {
  const url = new URL(returnTo, origin);
  url.searchParams.set("completionError", error);
  return url;
}

/**
 * Native form endpoint for checking a task off. With client JavaScript the
 * Home and Area cards still use their optimistic flow; this fallback keeps
 * check-off working on shared tablets without script, and routes shared-device
 * completions through the server-rendered member picker page.
 */
export async function POST(request: NextRequest) {
  const origin = requestOrigin(request);
  const form = await request.formData();
  const taskId = String(form.get("taskId") ?? "");
  const memberId = String(form.get("memberId") ?? "");
  const returnTo = safeReturnTo(form.get("returnTo"));
  const cookieStore = await cookies();
  const sharedDevice =
    cookieStore.get("houseful_shared_device_mode")?.value === "on";

  if (!taskId) {
    return NextResponse.redirect(new URL(returnTo, origin), 303);
  }

  if (!memberId && sharedDevice) {
    const picker = new URL(
      `/app/complete/${encodeURIComponent(taskId)}`,
      origin,
    );
    picker.searchParams.set("returnTo", returnTo);
    return NextResponse.redirect(picker, 303);
  }

  const rawCompletedAt = form.get("completedAt");
  const completedAt =
    typeof rawCompletedAt === "string" && rawCompletedAt
      ? rawCompletedAt
      : undefined;
  const result = await completeTaskAction(
    taskId,
    memberId || undefined,
    memberId ? sharedDevice : false,
    completedAt,
  );
  if (result?.error) {
    return NextResponse.redirect(withError(returnTo, result.error, origin), 303);
  }
  return NextResponse.redirect(new URL(returnTo, origin), 303);
}
