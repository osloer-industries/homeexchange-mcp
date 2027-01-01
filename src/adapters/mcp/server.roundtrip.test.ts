import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createServer } from './server';

const apiMock = vi.hoisted(() => ({
  bff: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  bffPost: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}));

vi.mock('../../api', () => ({ api: apiMock }));

describe('MCP server tool round trip', () => {
  let client: Client;
  let serverTransport: InMemoryTransport;
  let clientTransport: InMemoryTransport;

  beforeEach(async () => {
    vi.clearAllMocks();
    apiMock.bff.mockResolvedValue({ messages: [] });
    apiMock.bffPost.mockResolvedValue({ ok: true });

    [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const server = createServer();
    await server.connect(serverTransport);

    client = new Client({ name: 'test-client', version: '1.0.0' });
    await client.connect(clientTransport);
  });

  afterEach(async () => {
    await client.close();
  });

  it('advertises messaging tool parameters on tools/list', async () => {
    const listed = await client.listTools();
    const getMessages = listed.tools.find((tool) => tool.name === 'get_messages');
    const sendMessage = listed.tools.find((tool) => tool.name === 'send_message');

    expect(getMessages?.inputSchema).toMatchObject({
      type: 'object',
      required: ['conversation_id'],
      properties: { conversation_id: expect.objectContaining({ type: 'string' }) },
    });
    expect(sendMessage?.inputSchema).toMatchObject({
      type: 'object',
      required: expect.arrayContaining(['conversation_id', 'text']),
    });
  });

  it('passes conversation_id to get_messages', async () => {
    const result = await client.callTool({
      name: 'get_messages',
      arguments: { conversation_id: '1003283810' },
    });

    expect(result.isError).not.toBe(true);
    expect(apiMock.bff).toHaveBeenCalledWith('/v3/messages', { conversation_id: '1003283810' });
  });

  it('passes conversation_id and text to send_message', async () => {
    const result = await client.callTool({
      name: 'send_message',
      arguments: { conversation_id: '42', text: 'Hello' },
    });

    expect(result.isError).not.toBe(true);
    expect(apiMock.bffPost).toHaveBeenCalledWith('/v1/messages', {
      content: 'Hello',
      conversation: 42,
    });
  });
});