export { getUserId, login, type LoginOptions } from './adapters/browser/login';

import { loginFromArgv } from './login-cli';
import { runAsMain } from './run-as-main';

runAsMain(module, () => loginFromArgv());
