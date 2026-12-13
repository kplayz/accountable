import { z } from "zod";

/** The pieces the tools' argument schemas are made of. Free models are loose about types. */

const toNumber = (value: unknown) =>
  typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : value;

export const whole = z.preprocess(toNumber, z.number().int().min(0));
export const id = z.preprocess(toNumber, z.number().int().positive());
export const day = z.iso.date("Use YYYY-MM-DD.");

/** The arguments of a tool call, checked. A null is the same as leaving the argument out. */
export function readArguments<S extends z.ZodType>(schema: S, json: string): z.output<S> {
  const given: unknown = JSON.parse(json || "{}", (_key, value: unknown) => value ?? undefined);
  const checked = schema.safeParse(given);
  if (!checked.success) {
    throw new Error(`The arguments don't fit. ${z.prettifyError(checked.error)}`);
  }
  return checked.data;
}
