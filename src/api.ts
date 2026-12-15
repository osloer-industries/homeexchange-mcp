// Compatibility export. New application code depends on the port, while this
// adapter remains the only place that knows about sessions and HomeExchange HTTP.
export { api, invalidateSessionCache, SessionExpiredError } from './adapters/homeexchange/client';
export {
  InvalidSessionError,
  UpstreamBlockedError,
  UpstreamHttpError,
  UpstreamNetworkError,
  UpstreamParseError,
} from './errors';
export { resolveSessionPath } from './session';
