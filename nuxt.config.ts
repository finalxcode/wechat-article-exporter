const allowedEvalWarningFiles = ['/utils/index.ts', '/utils/download/Exporter.ts'];
const hasUmamiConfig = Boolean(process.env.NUXT_UMAMI_ID && process.env.NUXT_UMAMI_HOST);

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-10-30',
  css: ['~/style.css'],
  devtools: {
    enabled: false,
  },
  modules: [
    '@vueuse/nuxt',
    '@nuxt/ui',
    'nuxt-monaco-editor',
    '@sentry/nuxt/module',
    ...(hasUmamiConfig ? ['nuxt-umami'] : []),
  ],
  ssr: false,
  experimental: {
    appManifest: false,
  },
  runtimeConfig: {
    databaseUrl: process.env.DATABASE_URL,
    sessionSecret: process.env.SESSION_SECRET,
    sessionEncryptionKey: process.env.SESSION_ENCRYPTION_KEY,
    saasArtifactBase: process.env.SAAS_ARTIFACT_BASE || '.data',
    saasAdminEmails: process.env.SAAS_ADMIN_EMAILS || '',
    public: {
      aggridLicense: process.env.NUXT_AGGRID_LICENSE,
      sentry: {
        dsn: process.env.NUXT_SENTRY_DSN,
      },
    },
    debugMpRequest: false,
  },
  app: {
    head: {
      meta: [
        {
          name: 'referrer',
          content: 'no-referrer',
        },
      ],
      script: [
        {
          src: '/vendors/html-docx-js@0.3.1/html-docx.js',
          defer: true,
        },
      ],
    },
  },
  sourcemap: {
    client: 'hidden',
  },
  vite: {
    build: {
      chunkSizeWarningLimit: 4096,
      rollupOptions: {
        onwarn(warning, warn) {
          if (
            warning.code === 'EVAL' &&
            warning.id &&
            allowedEvalWarningFiles.some(file => warning.id?.endsWith(file))
          ) {
            return;
          }

          warn(warning);
        },
      },
    },
  },
  nitro: {
    minify: process.env.NODE_ENV === 'production',
    rollupConfig: {
      external: ['puppeteer'],
    },
    storage: {
      kv: {
        driver: process.env.NITRO_KV_DRIVER || 'memory',
        base: process.env.NITRO_KV_BASE,
      },
    },
  },
  monacoEditor: {
    locale: 'en',
    componentName: {
      codeEditor: 'MonacoEditor', // 普通编辑器组件名
      diffEditor: 'MonacoDiffEditor', // 差异编辑器组件名
    },
  },

  // https://docs.sentry.io/platforms/javascript/guides/nuxt/manual-setup/
  sentry: {
    org: process.env.NUXT_SENTRY_ORG,
    project: process.env.NUXT_SENTRY_PROJECT,
    authToken: process.env.NUXT_SENTRY_AUTH_TOKEN,
    telemetry: false,
    sourcemaps: {
      disable: true,
    },
  },

  // https://umami.nuxt.dev/api/configuration
  umami: {
    enabled: true,
    id: process.env.NUXT_UMAMI_ID,
    host: process.env.NUXT_UMAMI_HOST,
    domains: ['down.mptext.top'],
    ignoreLocalhost: true,
    autoTrack: true,
    logErrors: true,
  },
});
