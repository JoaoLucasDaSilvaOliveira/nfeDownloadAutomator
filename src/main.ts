import { createApp } from 'vue'
import styles from './assets/main.css?inline' // O ?inline traz o CSS como texto
import App from './App.vue'

function injectAutomation() {
  const id = 'nfe-automation-root';
  if (document.getElementById(id)) return;

  // 1. Cria o Elemento Hospedeiro (Host)
  const container = document.createElement('div');
  container.id = id;
  document.body.appendChild(container);

  // 2. Cria o Shadow DOM (A bolha de isolamento)
  const shadow = container.attachShadow({ mode: 'open' });

  // 3. Injeta o CSS (Tailwind) dentro da bolha
  // Isso garante que o estilo só exista aqui dentro
  const styleTag = document.createElement('style');
  styleTag.textContent = styles;
  shadow.appendChild(styleTag);

  // 4. Cria o ponto de montagem do Vue
  const mountPoint = document.createElement('div');
  shadow.appendChild(mountPoint);

  // 5. Monta o App
  createApp(App).mount(mountPoint);
}

injectAutomation();