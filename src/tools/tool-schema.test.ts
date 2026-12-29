import { describe, expect, it } from 'vitest';
import { type ZodObject, type ZodRawShape } from 'zod';

import { allTools } from '../adapters/mcp/server';

function zodObjectHasRequiredFields(schema: ZodObject<ZodRawShape>): boolean {
  const jsonSchema = schema.toJSONSchema({ target: 'draft-07' });
  return Array.isArray(jsonSchema.required) && jsonSchema.required.length > 0;
}

function publishedPropertiesEmpty(inputSchema: unknown): boolean {
  if (inputSchema === null || typeof inputSchema !== 'object') return true;
  if (!('properties' in inputSchema)) return true;
  const properties = inputSchema.properties;
  if (properties === null || typeof properties !== 'object') return true;
  return Object.keys(properties).length === 0;
}

describe('registered tool input schemas', () => {
  it('never publishes empty properties when the Zod schema has required fields', () => {
    const offenders = allTools.filter(
      (tool) =>
        zodObjectHasRequiredFields(tool.zodInputSchema) && publishedPropertiesEmpty(tool.inputSchema),
    );

    expect(offenders.map((tool) => tool.name)).toEqual([]);
  });
});