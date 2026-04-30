import { z } from "zod";

/**
 * Utility to convert a Zod schema into a human-readable TypeScript interface string.
 * Used to keep AI System Prompts in sync with internal models.
 */
export function zodToTs(schema: z.ZodTypeAny, indent: string = ""): string {
  if (schema instanceof z.ZodObject) {
    const shape = schema.shape;
    let result = "{\n";
    for (const key in shape) {
      const field = shape[key];
      const isOptional = field instanceof z.ZodOptional || field.isOptional();
      const description = field.description ? ` // ${field.description}` : "";
      result += `${indent}  ${key}${isOptional ? "?" : ""}: ${zodToTs(field, indent + "  ")};${description}\n`;
    }
    return result + indent + "}";
  }

  if (schema instanceof z.ZodArray) {
    return `${zodToTs(schema.element as any, indent)}[]`;
  }

  if (schema instanceof z.ZodEnum) {
    return (schema.options as string[]).map((option: string) => `"${option}"`).join(" | ");
  }

  if (schema instanceof z.ZodString) {
    return "string";
  }

  if (schema instanceof z.ZodNumber) {
    return "number";
  }

  if (schema instanceof z.ZodBoolean) {
    return "boolean";
  }

  if (schema instanceof z.ZodOptional) {
    return zodToTs(schema.unwrap() as any, indent);
  }

  if (schema instanceof z.ZodRecord) {
    return `Record<string, ${zodToTs((schema._def as any).valueType, indent)}>`;
  }

  if (schema instanceof z.ZodUnion) {
    return (schema._def as any).options.map((option: any) => zodToTs(option, indent)).join(" | ");
  }

  if (schema instanceof z.ZodLiteral) {
    const value = schema.value;
    return typeof value === "string" ? `"${value}"` : String(value);
  }

  if (schema instanceof z.ZodDefault) {
    return zodToTs((schema._def as any).innerType, indent);
  }

  // Add more Zod types as needed
  return "any";
}
