import { request } from '#shared/utils/request';
import type { GetAuthKeyResult } from '~/types/types';

export default () => {
  const loginAccount = useLoginAccount();

  async function validateAuthKey(): Promise<boolean> {
    if (!loginAccount.value) {
      return false;
    }

    try {
      const resp = await request<GetAuthKeyResult>('/api/public/v1/authkey');
      if (resp.code === 0) {
        return true;
      }
    } catch (e) {
      console.warn('auth-key validation failed:', e);
    }

    loginAccount.value = null;
    return false;
  }

  return {
    validateAuthKey,
  };
};
