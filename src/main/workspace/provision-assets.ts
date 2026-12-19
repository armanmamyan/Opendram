import setupFunction from "../../../supabase/functions/setup.ts?supabase-function";
import workspaceFunction from "../../../supabase/functions/workspace.ts?supabase-function";

export { setupFunction, workspaceFunction };

export const migrations = Object.entries(
  import.meta.glob<string>("../../../supabase/migrations/*.sql", {
    eager: true,
    query: "?raw",
    import: "default",
  }),
)
  .sort(([left], [right]) => left.localeCompare(right))
  .map(([file, query]) => ({
    name: file
      .split("/")
      .at(-1)!
      .replace(/\.sql$/, ""),
    query,
  }));
