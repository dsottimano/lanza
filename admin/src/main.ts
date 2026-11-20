import { createApp } from "vue";
import App from "./App.vue";
import { router } from "./router";
import "./styles.css";
import { watchStaleBundle } from "./stale-bundle";

watchStaleBundle();

createApp(App).use(router).mount("#app");
