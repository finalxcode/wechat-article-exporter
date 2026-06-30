import LoginModal from '~/components/modal/Login.vue';

export default () => {
  const modal = useModal();
  const loginAccount = useLoginAccount();
  const { validateAuthKey } = useAuthKeyCheck();

  // 检查是否有登录信息
  async function checkLogin() {
    if (loginAccount.value === null) {
      modal.open(LoginModal);
      return false;
    }

    const valid = await validateAuthKey();
    if (!valid) {
      modal.open(LoginModal);
      return false;
    }

    return true;
  }

  return {
    checkLogin,
  };
};
