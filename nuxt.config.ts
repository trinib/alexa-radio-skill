// https://v3.nuxtjs.org/api/configuration/nuxt.config
export default defineNuxtConfig({
    // pages run only in your browser, where you are signed in
    ssr: false,
    app: {
        head: {
          title: 'My Radio',
          meta: [
            { name: 'viewport', content: 'width=device-width, initial-scale=1' },
            // lets a phone put the site on its home screen and open it like an app
            { name: 'theme-color', content: '#15131f' },
            { name: 'mobile-web-app-capable', content: 'yes' },
            { name: 'apple-mobile-web-app-capable', content: 'yes' },
            { name: 'apple-mobile-web-app-title', content: 'My Radio' },
          ],
          link: [
            { rel: 'manifest', href: '/manifest.webmanifest' },
            { rel: 'icon', type: 'image/png', href: '/icon-192.png' },
            { rel: 'apple-touch-icon', href: '/icon-180.png' },
          ],
        }
      },
    css: ["~/assets/css/styles.css"],
    modules: ['@nuxtjs/tailwindcss', '@nuxt/content'],
    build : {
      transpile: ['vue-toastification']
   },
   runtimeConfig: {
    public: {
      FIREBASE_API_KEY: process.env.FIREBASE_API_KEY,
      FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
    },
    private: {
      FIREBASE_API_KEY: process.env.FIREBASE_API_KEY,
      FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID
      // WHATSAPP_ACCESS_TOKEN: process.env.WHATSAPP_ACCESS_TOKEN,
      // OPENAI_KEY: process.env.OPENAI_KEY
    }
  }
})
