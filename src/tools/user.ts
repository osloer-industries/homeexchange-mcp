import { isJsonRecord, readBoolean, readNumber } from './record-access';
import { READ_ONLY_TOOL_ANNOTATIONS } from './tool-annotations';
import { api, z, zodTool, type ToolArgs, type ZodRegisteredTool } from './tool-common';

const userIdArgs = z.object({ user_id: z.string().min(1) });

export const userTools: ZodRegisteredTool[] = [
  zodTool(
    'get_user_profile',
    "Get a member's public profile on HomeExchange, including response time when available.",
    userIdArgs,
    READ_ONLY_TOOL_ANNOTATIONS,
  ),
  zodTool(
    'get_user_achievements',
    'Get achievements for a HomeExchange member.',
    userIdArgs,
    READ_ONLY_TOOL_ANNOTATIONS,
  ),
  zodTool(
    'get_user_ratings',
    'Get ratings left for a HomeExchange member.',
    userIdArgs,
    READ_ONLY_TOOL_ANNOTATIONS,
  ),
  zodTool(
    'get_user_response_time',
    "Get a member's typical response time and whether they are a new user.",
    userIdArgs,
    READ_ONLY_TOOL_ANNOTATIONS,
  ),
];

type ResponseTimeFields = {
  is_new_user: boolean | null;
  response_time: number | null;
};

async function fetchResponseTimeFields(userId: string): Promise<ResponseTimeFields | null> {
  try {
    const payload = await api.get(`/v1/users/${userId}/response/time`);
    if (!isJsonRecord(payload)) return null;
    return {
      response_time: readNumber(payload, 'response_time'),
      is_new_user: readBoolean(payload, 'is_new_user'),
    };
  } catch {
    return null;
  }
}

function mergeProfileWithResponseTime(profile: unknown, responseTime: ResponseTimeFields | null): unknown {
  if (!responseTime || !isJsonRecord(profile)) return profile;
  return {
    ...profile,
    response_time: responseTime.response_time,
    is_new_user: responseTime.is_new_user,
  };
}

export async function handleUser(name: string, args: ToolArgs): Promise<unknown> {
  switch (name) {
    case 'get_user_profile': {
      const { user_id } = userIdArgs.parse(args);
      const [profile, responseTime] = await Promise.all([
        api.get(`/v1/users/${user_id}`),
        fetchResponseTimeFields(user_id),
      ]);
      return mergeProfileWithResponseTime(profile, responseTime);
    }

    case 'get_user_response_time': {
      const { user_id } = userIdArgs.parse(args);
      const fields = await fetchResponseTimeFields(user_id);
      return (
        fields ?? {
          response_time: null,
          is_new_user: null,
        }
      );
    }

    case 'get_user_achievements': {
      const { user_id } = userIdArgs.parse(args);
      return api.get(`/v1/achievement/${user_id}`);
    }

    case 'get_user_ratings': {
      const { user_id } = userIdArgs.parse(args);
      return api.get(`/v1/ratings/${user_id}`);
    }

    default:
      throw new Error(`Unknown user tool: ${name}`);
  }
}