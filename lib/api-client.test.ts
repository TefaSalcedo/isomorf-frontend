import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from './api-client';

vi.mock('./device/identity', () => ({
  getOrCreateDeviceIdentity: vi.fn().mockResolvedValue({ keyId: 'dev-1' }),
  regenerateDeviceIdentity: vi.fn().mockResolvedValue({ keyId: 'dev-2' }),
  signDeviceRequest: vi.fn().mockResolvedValue({ 'X-Device-Key-Id': 'dev-1', 'X-Device-Timestamp': '0', 'X-Device-Nonce': 'n', 'X-Device-Signature': 's' }),
}));

function jsonResponse(status: number, body: unknown = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('project axes and levels endpoints', () => {
  it('reads defaults and signs replacement payloads for both resources', async () => {
    const grid = { grid_systems: [], glue_elements: false };
    const levels = { stories: [{ id: 'base', name: 'Base', elevation_z: 0, height: 280, is_base: true, is_roof: false }] };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(200, { grid_systems: [], glue_elements: true }))
      .mockResolvedValueOnce(jsonResponse(200, { stories: [] }))
      .mockResolvedValueOnce(jsonResponse(200, grid))
      .mockResolvedValueOnce(jsonResponse(200, levels));
    vi.stubGlobal('fetch', fetchMock);
    await expect(api.getProjectGrids('p1')).resolves.toEqual({ grid_systems: [], glue_elements: true });
    await expect(api.getProjectLevels('p1')).resolves.toEqual({ stories: [] });
    await expect(api.updateProjectGrids('p1', grid)).resolves.toEqual(grid);
    await expect(api.updateProjectLevels('p1', levels)).resolves.toEqual(levels);
    for (const [i, suffix] of ['grids', 'levels', 'grids', 'levels'].entries()) {
      const [url, init] = fetchMock.mock.calls[i];
      expect(url).toMatch(new RegExp(`/api/projects/p1/${suffix}$`));
      expect(new Headers(init.headers).has('X-Device-Key-Id')).toBe(i >= 2);
      expect(init.method ?? 'GET').toBe(i < 2 ? 'GET' : 'PUT');
      if (i >= 2) expect(JSON.parse(init.body)).toEqual(i === 2 ? grid : levels);
    }
  });

  it('propagates backend validation errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(422, { detail: 'Story names must be unique' })));
    await expect(api.updateProjectLevels('p1', { stories: [] })).rejects.toMatchObject({ status: 422, message: 'Story names must be unique' });
  });
});

describe('request handling', () => {
  it('returns the parsed body on success', async () => {
    const user = { id: 'u1', email: 'a@b.com', first_name: 'A', last_name: 'B' };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, user)));
    await expect(api.me()).resolves.toEqual(user);
  });

  it('throws ApiError with status and detail on client errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(404, { detail: 'Project not found' })));
    await expect(api.me()).rejects.toMatchObject({ status: 404, message: 'Project not found' });
    await expect(api.me()).rejects.toBeInstanceOf(ApiError);
  });

  it('maps server errors to a friendly message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(500, { detail: 'boom' })));
    await expect(api.me()).rejects.toMatchObject({ status: 500, message: expect.stringContaining('could not complete') });
  });

  it('returns undefined for 204 responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(api.logout()).resolves.toBeUndefined();
  });

  it('reports connection failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    await expect(api.me()).rejects.toThrow('Unable to connect to the API');
  });
});

describe('team endpoints', () => {
  function capture() {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse(200, {})));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }
  function call(fetchMock: ReturnType<typeof vi.fn>, index = 0): { url: string; init: RequestInit } {
    const [url, init] = fetchMock.mock.calls[index] as [string, RequestInit];
    return { url, init };
  }

  it('lists teams without device proof', async () => {
    const fetchMock = capture();
    await api.teams();
    const { url, init } = call(fetchMock);
    expect(url).toMatch(/\/api\/teams$/);
    expect(new Headers(init.headers).has('X-Device-Key-Id')).toBe(false);
  });

  it('signs team mutations with device proof', async () => {
    const fetchMock = capture();
    await api.createTeam({ name: 'Structures' });
    const { url, init } = call(fetchMock);
    expect(url).toMatch(/\/api\/teams$/);
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ name: 'Structures' }));
    expect(new Headers(init.headers).has('X-Device-Key-Id')).toBe(true);
  });

  it('builds invite, member and share routes', async () => {
    const fetchMock = capture();
    await api.invitePreview('tok');
    await api.acceptInvite('tok');
    await api.updateMemberRole('t1', 'm1', 'editor');
    await api.shareProject('t1', 'p1');
    await api.unshareProject('t1', 'p1');
    expect(call(fetchMock, 0).url).toMatch(/\/api\/teams\/invites\/tok$/);
    expect(call(fetchMock, 1)).toMatchObject({ url: expect.stringMatching(/\/api\/teams\/invites\/accept$/), init: { method: 'POST', body: JSON.stringify({ token: 'tok' }) } });
    expect(call(fetchMock, 2)).toMatchObject({ url: expect.stringMatching(/\/api\/teams\/t1\/members\/m1\/role$/), init: { method: 'PATCH', body: JSON.stringify({ role: 'editor' }) } });
    expect(call(fetchMock, 3)).toMatchObject({ url: expect.stringMatching(/\/api\/teams\/t1\/projects$/), init: { method: 'POST', body: JSON.stringify({ project_id: 'p1' }) } });
    expect(call(fetchMock, 4)).toMatchObject({ url: expect.stringMatching(/\/api\/teams\/t1\/projects\/p1$/), init: { method: 'DELETE' } });
  });
});

describe('load case endpoints', () => {
  it('sends signed project-scoped updates and handles a 204 delete', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(200, { id: 'c1', name: 'Wind' }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.updateLoadCase('p1', 'c1', { name: 'Wind' })).resolves.toMatchObject({ name: 'Wind' });
    await expect(api.deleteLoadCase('p1', 'c1')).resolves.toBeUndefined();
    const route = expect.stringMatching(/\/api\/projects\/p1\/load-cases\/c1$/);
    expect(fetchMock).toHaveBeenNthCalledWith(1, route, expect.objectContaining({ method: 'PUT', body: '{"name":"Wind"}' }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, route, expect.objectContaining({ method: 'DELETE' }));
    for (const [, init] of fetchMock.mock.calls) {
      expect(new Headers(init.headers).get('X-Device-Key-Id')).toBe('dev-1');
    }
  });
});
