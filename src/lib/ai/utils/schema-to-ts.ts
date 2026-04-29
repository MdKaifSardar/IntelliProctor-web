import { z } from "zod";

/**
 * A simple utility to convert basic Zod schemas to a TypeScript-like interface string 
 * for use in AI prompts. This ensures the prompt always matches the actual codebase.
 */
export function zodToTs(schema: z.ZodTypeAny, name: string): string {
  if (schema instanceof z.ZodObject) {
    const shape = schema.shape;
    let result = `interface ${name} {\n`;
    for (const key in shape) {
      const field = shape[key];
      const isOptional = field instanceof z.ZodOptional || field.isOptional();
      result += `  ${key}${isOptional ? "?" : ""}: ${getZodTypeString(field)};\n`;
    }
    result += `}`;
    return result;
  }
  return `type ${name} = ${getZodTypeString(schema)};`;
}

function getZodTypeString(schema: z.ZodTypeAny): string {
  // Unwrap optional/nullable
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodNullable) {
    return getZodTypeString((schema._def as any).innerType);
  }

  if (schema instanceof z.ZodString) return "string";
  if (schema instanceof z.ZodNumber) return "number";
  if (schema instanceof z.ZodBoolean) return "boolean";
  if (schema instanceof z.ZodArray) return `${getZodTypeString((schema._def as any).type)}[]`;
  if (schema instanceof z.ZodEnum) {
    return (schema._def as any).values.map((v: string) => `"${v}"`).join(" | ");
  }
  if (schema instanceof z.ZodLiteral) {
    return typeof (schema._def as any).value === "string" ? `"${(schema._def as any).value}"` : String((schema._def as any).value);
  }
  if (schema instanceof z.ZodUnion) {
    return (schema._def as any).options.map((opt: z.ZodTypeAny) => getZodTypeString(opt)).join(" | ");
  }
  if (schema instanceof z.ZodRecord) {
    return `Record<${getZodTypeString((schema._def as any).keyType)}, ${getZodTypeString((schema._def as any).valueType)}>`;
  }
  if (schema instanceof z.ZodObject) {
    const shape = (schema as z.ZodObject<any>).shape;
    let result = "{\n";
    for (const key in shape) {
      const field = shape[key];
      const isOptional = field instanceof z.ZodOptional || field.isOptional();
      result += `    ${key}${isOptional ? "?" : ""}: ${getZodTypeString(field)};\n`;
    }
    result += "  }";
    return result;
  }

  return "any";
}
