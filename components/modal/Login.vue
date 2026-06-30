<script setup lang="ts">
import { request } from '#shared/utils/request';
import type { LoginAccount, ScanLoginResult, StartLoginResult } from '~/types/types';

const modal = useModal();

const qrcodeSrc = ref('');
const loading = ref(false);
const msg = ref('');

const checkTimer = ref<number | null>(null);

const loginAccount = useLoginAccount();

onMounted(() => {
  getQrcode();
});

function closeModal() {
  modal.close();
  window.clearTimeout(checkTimer.value!);
  checkTimer.value = null;
}

async function newLoginSession() {
  const sid = new Date().getTime().toString() + Math.floor(Math.random() * 100);
  const resp = await request<StartLoginResult>(`/api/web/login/session/${sid}`, { method: 'POST' });
  if (!resp || !resp.base_resp || resp.base_resp.ret !== 0) {
    throw new Error(`${resp?.base_resp?.err_msg || '获取登录会话失败'}`);
  }
}

async function getQrcode() {
  try {
    loading.value = true;
    msg.value = '获取登录二维码';
    await newLoginSession();
    qrcodeSrc.value = `/api/web/login/getqrcode?rnd=${Math.random()}`;
    msg.value = '';
    _check();
  } catch (e: any) {
    msg.value = e.message;
    qrcodeSrc.value = 'https://placehold.co/320?text=qrcode';
  } finally {
    loading.value = false;
  }
}

function _check() {
  window.clearTimeout(checkTimer.value!);
  if (modal.isOpen.value) {
    checkTimer.value = window.setTimeout(checkQrcodeStatus, 2000);
  }
}

async function checkQrcodeStatus() {
  try {
    const resp = await request<ScanLoginResult>('/api/web/login/scan');
    if (resp && resp.base_resp && resp.base_resp.ret === 0) {
      switch (resp.status) {
        case 0:
          _check();
          break;
        case 1:
          msg.value = '已确认，正在登录中';
          await bizLogin();
          break;
        case 2:
        case 3:
          qrcodeSrc.value = `/api/web/login/getqrcode?rnd=${Math.random()}`;
          _check();
          break;
        case 4:
        case 6:
          if (resp.acct_size >= 1) {
            loading.value = true;
            msg.value = '扫码成功，等待确认';
            qrcodeSrc.value = '';
          } else {
            msg.value = '没有可登录账号';
          }
          _check();
          break;
        case 5:
          msg.value = '该账号尚未绑定邮箱';
          _check();
          break;
      }
    }
  } catch (e: any) {
    msg.value = e.message || '检查二维码状态失败';
    loading.value = false;
  }
}

async function bizLogin() {
  try {
    loading.value = true;
    const resp = await request<LoginAccount>('/api/web/login/bizlogin', { method: 'POST' });
    if (resp.err) {
      throw new Error(resp.err);
    }
    msg.value = '登录成功';
    loginAccount.value = resp;
    closeModal();
  } catch (e: any) {
    msg.value = e.message;
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <UModal prevent-close :ui="{ width: 'w-full sm:max-w-[440px]' }">
    <UCard class="w-full border-none shadow-2xl">
      <template #header>
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="flex size-9 items-center justify-center rounded-lg bg-green-500/10">
              <svg class="size-5 fill-green-600 dark:fill-green-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="0">
                <!-- WeChat-inspired speech bubble icon -->
                <path d="M17 2C9.8 2 4 6.5 4 12c0 2.7 1.4 5.2 3.7 6.9L7 22l3.5-1.8C11.5 20.5 12.7 21 14 21c7.2 0 13-4.5 13-10S21.2 2 17 2z" fill="currentColor"/>
                <circle cx="9.5" cy="10.5" r="0.8" fill="white"/>
                <circle cx="12.5" cy="10.5" r="0.8" fill="white"/>
                <path d="M10 13.5c0 0 1 1 3 1s3-1 3-1" stroke="white" stroke-width="0.8" stroke-linecap="round"/>
              </svg>
            </div>
            <div>
              <h2 class="text-base font-semibold text-slate-900 dark:text-slate-100">登录微信公众号</h2>
              <p class="text-xs text-slate-500 dark:text-slate-400">扫码即可授权登录</p>
            </div>
          </div>
          <UButton
            square
            variant="ghost"
            color="gray"
            icon="i-lucide:x"
            class="size-8 text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:text-slate-300 dark:hover:bg-slate-700"
            @click="closeModal"
          />
        </div>
      </template>

      <div class="flex flex-col items-center gap-5 py-2">
        <!-- QR Code -->
        <div v-if="qrcodeSrc && !loading" class="relative flex flex-col items-center gap-4">
          <!-- QR Frame -->
          <div class="relative rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <!-- Corner accents -->
            <div class="absolute -left-px top-0 h-6 w-0.5 rounded-r bg-green-500" />
            <div class="absolute -right-px top-0 h-6 w-0.5 rounded-l bg-green-500" />
            <div class="absolute -left-px bottom-0 h-6 w-0.5 rounded-r bg-green-500" />
            <div class="absolute -right-px bottom-0 h-6 w-0.5 rounded-l bg-green-500" />
            <img :src="qrcodeSrc" alt="登录二维码" class="size-[240px] rounded-lg object-contain" />
          </div>
          <!-- Scan steps -->
          <div class="flex items-center gap-6 text-xs text-slate-500 dark:text-slate-400">
            <div class="flex items-center gap-1.5">
              <span class="flex size-5 items-center justify-center rounded-full bg-green-500/10 text-[10px] font-medium text-green-600 dark:text-green-500">1</span>
              <span>打开微信</span>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="flex size-5 items-center justify-center rounded-full bg-green-500/10 text-[10px] font-medium text-green-600 dark:text-green-500">2</span>
              <span>扫一扫</span>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="flex size-5 items-center justify-center rounded-full bg-green-500/10 text-[10px] font-medium text-green-600 dark:text-green-500">3</span>
              <span>扫码登录</span>
            </div>
          </div>
        </div>

        <!-- Waiting for scan -->
        <div v-else-if="!qrcodeSrc && !loading" class="flex flex-col items-center gap-3 py-6">
          <div class="flex size-12 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-700">
            <svg class="size-6 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="7" height="7" rx="1"/>
              <rect x="14" y="3" width="7" height="7" rx="1"/>
              <rect x="3" y="14" width="7" height="7" rx="1"/>
              <rect x="14" y="14" width="7" height="7" rx="1"/>
            </svg>
          </div>
          <p class="text-sm text-slate-500 dark:text-slate-400">二维码加载失败，请点击下方刷新</p>
        </div>

        <!-- Loading -->
        <div v-if="loading" class="flex flex-col items-center gap-3 py-6">
          <div class="relative">
            <div class="size-10 rounded-full border-2 border-green-500/20 border-t-green-500" />
          </div>
          <p class="text-sm font-medium text-slate-700 dark:text-slate-300">{{ msg || '登录中...' }}</p>
          <p v-if="!msg" class="animate-pulse text-xs text-slate-400">请稍候</p>
        </div>

        <!-- Error Message -->
        <p v-if="msg && !loading" class="flex items-center gap-1.5 text-sm text-rose-500">
          <svg class="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
          {{ msg }}
        </p>
      </div>

      <template #footer>
        <UButton
          icon="i-lucide:rotate-cw"
          :disabled="loading"
          class="rounded-lg bg-green-500/10 text-sm text-green-600 hover:bg-green-500/20 hover:text-green-700 dark:text-green-500 dark:hover:bg-green-500/20"
          variant="ghost"
          size="sm"
          @click="getQrcode"
        >
          刷新二维码
        </UButton>
      </template>
    </UCard>
  </UModal>
</template>
