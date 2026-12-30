import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './ui/App.vue'
import './style.scss'
import './ui/town.scss'

createApp(App).use(createPinia()).mount('#app')
