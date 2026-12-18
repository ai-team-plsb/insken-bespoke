// Quick (QuickSight) registration and embed (CONTRACT 8). Quick reads the tables live through Athena, so nothing is refreshed here.
// Chat uses only an existing portal Reader. Never reuse a broader company identity for chat.
import { HttpError } from './validation.mjs';

export function createQuick({ client, env = process.env } = {}) {
  let sdk;
  const load = async () => {
    if (!sdk) {
      const m = await import('@aws-sdk/client-quicksight');
      sdk = { ...m, client: client || new m.QuickSightClient({}) };
    }
    return sdk;
  };
  const account = env.QUICK_ACCOUNT_ID, ns = env.QUICK_NAMESPACE || 'default';

  async function describe(k, userName) {
    try {
      const r = await k.client.send(new k.DescribeUserCommand({ AwsAccountId: account, Namespace: ns, UserName: userName }));
      return r.User && r.User.Active !== false ? r.User : null;
    } catch (e) {
      if (e?.name === 'ResourceNotFoundException') return null;
      throw e;
    }
  }

  return {
    async embedUrl(email, chat = false) {
      if (!account || !env.QUICK_DASHBOARD_ID) throw new HttpError(503, 'Papan pemuka belum disediakan.');
      const k = await load();
      const roleName = (env.QUICK_USER_ROLE_ARN || '').split('/').pop();
      // 1 and 2: existing user (QUICKSIGHT identity named by email, or IAM identity role/email)
      if (chat && (!roleName || !env.PORTAL_ORIGIN || !env.QUICK_CHAT_AGENT_ID || env.ENV_NAME !== 'test')) {
        throw new HttpError(503, 'Sembang belum disediakan.');
      }
      let user = chat ? null : await describe(k, email);
      if (!user && roleName) user = await describe(k, `${roleName}/${email}`);
      if (chat) {
        if (user?.Role !== 'READER' || user.IdentityType !== 'IAM' || user.Email?.toLowerCase() !== email.toLowerCase()) {
          throw new HttpError(503, 'Sembang memerlukan akaun pembaca SEMy.');
        }
        const result = await k.client.send(new k.GenerateEmbedUrlForRegisteredUserCommand({
          AwsAccountId: account, UserArn: user.Arn, SessionLifetimeInMinutes: 60,
          ExperienceConfiguration: { QuickChat: {} }, AllowedDomains: [env.PORTAL_ORIGIN]
        }));
        return result.EmbedUrl;
      }
      // 3: register
      if (!user) {
        const r = await k.client.send(new k.RegisterUserCommand({
          AwsAccountId: account, Namespace: ns, IdentityType: 'IAM', IamArn: env.QUICK_USER_ROLE_ARN,
          SessionName: email, Email: email, UserRole: env.QUICK_READER_ROLE || 'READER'
        }));
        user = r.User;
      }
      // 4: group membership
      try {
        await k.client.send(new k.CreateGroupMembershipCommand({
          AwsAccountId: account, Namespace: ns, GroupName: env.QUICK_GROUP, MemberName: user.UserName
        }));
      } catch (e) {
        if (!(e?.name === 'ResourceExistsException' || /already/i.test(e?.message || ''))) throw e;
      }
      // 5: embed URL
      const r = await k.client.send(new k.GenerateEmbedUrlForRegisteredUserCommand({
        AwsAccountId: account, UserArn: user.Arn, SessionLifetimeInMinutes: 600,
        ExperienceConfiguration: { Dashboard: { InitialDashboardId: env.QUICK_DASHBOARD_ID } },
        ...(env.PORTAL_ORIGIN ? { AllowedDomains: [env.PORTAL_ORIGIN] } : {})
      }));
      return r.EmbedUrl;
    }
  };
}
