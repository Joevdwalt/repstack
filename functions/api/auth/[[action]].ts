import { accountAction } from '../../../server/account-actions.js';
import { type AuthEnv, json, sameOrigin } from '../../../server/auth.js';
export const onRequest: PagesFunction<AuthEnv> = async ({ request, env, params }) => {
    const action = Array.isArray(params.action) ? params.action.join('/') : params.action;
    if (!['session', 'login', 'signup', 'logout'].includes(String(action)))
        return json(404, { error: 'Not found.' });
    const method = action === 'session' ? 'GET' : 'POST';
    if (request.method !== method)
        return json(405, { error: 'Method not allowed.' }, { Allow: method });
    if (method === 'POST' && !sameOrigin(request))
        return json(403, { error: 'Please sign in from Repstack.' });
    if (!env.DB)
        return json(503, { error: 'Accounts are temporarily unavailable.' });
    try {
        return await accountAction(request, env.DB, action!);
    }
    catch (error) {
        console.error('Account request failed', error instanceof Error ? error.message : 'Unknown error');
        return json(503, { error: 'Accounts are temporarily unavailable. Please try again.' });
    }
};
