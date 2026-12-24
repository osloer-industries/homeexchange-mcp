import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toolMocks = vi.hoisted(() => ({
  handleSearch: vi.fn<(name: string, args: unknown) => Promise<unknown>>(),
  handleMessaging: vi.fn<(name: string, args: unknown) => Promise<unknown>>(),
  handleUser: vi.fn<(name: string, args: unknown) => Promise<unknown>>(),
  handleAccount: vi.fn<(name: string, args: unknown) => Promise<unknown>>(),
}));

vi.mock('./tools/search', () => ({
  searchTools: [{ name: 'search', description: 'Search', inputSchema: { type: 'object' } }],
  handleSearch: toolMocks.handleSearch,
}));
vi.mock('./tools/messaging', () => ({
  messagingTools: [{ name: 'message', description: 'Message', inputSchema: { type: 'object' } }],
  handleMessaging: toolMocks.handleMessaging,
}));
vi.mock('./tools/user', () => ({
  userTools: [{ name: 'user', description: 'User', inputSchema: { type: 'object' } }],
  handleUser: toolMocks.handleUser,
}));
vi.mock('./tools/account', () => ({
  accountTools: [{ name: 'account', description: 'Account', inputSchema: { type: 'object' } }],
  handleAccount: toolMocks.handleAccount,
}));

import {
  allTools,
  createServer,
  handleToolCall,
  listTools,
  main,
  reportFatal,
} from './mcp';

describe('MCP server', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    toolMocks.handleSearch.mockResolvedValue({ source: 'search' });
    toolMocks.handleMessaging.mockResolvedValue({ source: 'messaging' });
    toolMocks.handleUser.mockResolvedValue({ source: 'user' });
    toolMocks.handleAccount.mockResolvedValue({ source: 'account' });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists tools from every category', () => {
    expect(allTools.map((tool) => tool.name)).toEqual(['search', 'message', 'user', 'account']);
    expect(listTools()).toEqual({ tools: allTools });
  });

  it.each([
    ['search', 'handleSearch', 'search'],
    ['message', 'handleMessaging', 'messaging'],
    ['user', 'handleUser', 'user'],
    ['account', 'handleAccount', 'account'],
  ] as const)('dispatches %s tools through %s', async (name, handler, source) => {
    const args = { value: 1 };

    await expect(handleToolCall(name, args)).resolves.toEqual({
      content: [{ type: 'text', text: JSON.stringify({ source }, null, 2) }],
    });
    expect(toolMocks[handler]).toHaveBeenCalledWith(name, args);
  });

  it('returns MCP errors for unknown tools', async () => {
    await expect(handleToolCall('unknown')).resolves.toEqual({
      content: [{ type: 'text', text: 'Error: Unknown tool: unknown' }],
      isError: true,
    });
  });

  it('normalizes non-Error failures from handlers', async () => {
    toolMocks.handleSearch.mockRejectedValueOnce('offline');

    await expect(handleToolCall('search')).resolves.toEqual({
      content: [{ type: 'text', text: 'Error: offline' }],
      isError: true,
    });
  });

  it('creates an MCP server with registered handlers', () => {
    expect(createServer()).toBeInstanceOf(McpServer);
  });

  it('connects the server to its transport', async () => {
    const server = createServer();
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const connect = vi.fn<(transport: StdioServerTransport) => Promise<void>>().mockResolvedValue(undefined);

    await main(server, connect);

    expect(connect).toHaveBeenCalledOnce();
    expect(write).toHaveBeenCalledWith('HomeExchange MCP server running (stdio)\n');
  });

  it('reports fatal startup errors and exits', () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const exit = vi.spyOn(process, 'exit').mockImplementation((): never => {
      throw new Error('process exited');
    });

    expect(() => reportFatal(new Error('broken'))).toThrow('process exited');

    expect(write).toHaveBeenCalledWith('Fatal: Error: broken\n');
    expect(exit).toHaveBeenCalledWith(1);
  });
});
