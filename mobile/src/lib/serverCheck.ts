import { request, serverUrlProblem } from './api';
import { describeConnectionFailure, ServerCheck } from './connectionMessages';

/** Health check that keeps the reason for a failure, instead of swallowing it. */
export async function checkServerDetailed(baseUrl: string): Promise<ServerCheck> {
  const checkedAt = Date.now();
  const problem = serverUrlProblem(baseUrl);
  if (problem) return { reachable: false, detail: problem, checkedAt };

  try {
    const result = await request<{ ok: boolean }>(
      baseUrl,
      '/api/health',
      { method: 'GET' },
      { timeout: 2_500, auth: false },
    );
    if (result?.ok !== true) {
      return {
        reachable: false,
        detail: 'The server answered, but it is not the Luwas sync server.',
        checkedAt,
      };
    }
    return { reachable: true, detail: 'Connected to server.', checkedAt };
  } catch (error) {
    return { reachable: false, detail: describeConnectionFailure(error), checkedAt };
  }
}
