import { monotonicFactory } from "ulid";
import { ID_PREFIXES, type IdEntity } from "../schema/enums.ts";

const ulid = monotonicFactory();

export function newId(entity: IdEntity): string {
  return `${ID_PREFIXES[entity]}-${ulid()}`;
}

export function entityOf(id: string): IdEntity | null {
  const dash = id.indexOf("-");
  if (dash < 0) return null;
  const prefix = id.slice(0, dash);
  for (const [entity, p] of Object.entries(ID_PREFIXES) as [
    IdEntity,
    string,
  ][]) {
    if (p === prefix) return entity;
  }
  return null;
}
