import { redirect } from "next/navigation";

/**
 * The areas page already shows every room and every shared job, so the old
 * whole-house view is kept only as a redirect for existing links.
 */
export default function HouseholdPage() {
  redirect("/app/areas");
}
