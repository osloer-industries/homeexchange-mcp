import { type Tool, type ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import { type ZodObject, type ZodRawShape } from 'zod';

/** Tool metadata plus the Zod object used for MCP registration and validation. */
export type ZodRegisteredTool<T extends ZodRawShape = ZodRawShape> = Tool & {
  zodInputSchema: ZodObject<T>;
};

export function zodTool<T extends ZodRawShape>(
  name: string,
  description: string,
  schema: ZodObject<T>,
  annotations?: ToolAnnotations,
): ZodRegisteredTool<T> {
  const inputSchema = schema.toJSONSchema({ target: 'draft-07' });
  if (!isMcpInputSchema(inputSchema)) throw new Error('MCP tool schemas must be objects');
  return {
    name,
    description,
    inputSchema,
    zodInputSchema: schema,
    ...(annotations ? { annotations } : {}),
  };
}

function isMcpInputSchema(value: unknown): value is Tool['inputSchema'] {
  return typeof value === 'object' && value !== null && 'type' in value && value.type === 'object';
}
