export type SupabaseErrorLike = {
  code?: string;
  message: string;
};

/**
 * PostgREST reports missing tables, columns and functions with a handful of
 * codes depending on the client version. Treat them all as "this migration
 * has not been applied yet" so older features keep working.
 */
export function isMissingSchemaError(error: SupabaseErrorLike) {
  return (
    error.code === "42703" ||
    error.code === "42P01" ||
    error.code === "PGRST202" ||
    error.code === "PGRST204" ||
    error.code === "PGRST205" ||
    /does not exist|could not find the .*(column|function|table)/i.test(
      error.message,
    )
  );
}

export function isMissingScheduleColumn(error: SupabaseErrorLike) {
  return (
    isMissingSchemaError(error) &&
    /frequency_(weekday|monthday)|column/i.test(error.message)
  );
}

export const SCHEMA_UPGRADE_HINT =
  "This needs the latest database update. Run the newest Supabase migration in the SQL editor, then try again.";
