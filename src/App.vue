<script setup lang="ts">
  import { ref, onMounted } from 'vue';

  const baixando = ref(false);
  const progresso = ref(0);
  const total = ref(0);
  const paginaAtual = ref(1);
  const erros = ref(0); // Contador de falhas

  const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

  onMounted(() => {
    const estadoSalvo = localStorage.getItem('nfe_bot_ativo');
    const paginaSalva = localStorage.getItem('nfe_bot_pagina');

    if (estadoSalvo === 'true') {
      console.log('Recuperando estado do robô...');
      baixando.value = true;
      if (paginaSalva) paginaAtual.value = parseInt(paginaSalva);
      
      setTimeout(() => {
        rodarBot();
      }, 800); // Reduzi tempo de start
    }
  });

  function pararBot() {
    baixando.value = false;
    localStorage.setItem('nfe_bot_ativo', 'false');
    localStorage.removeItem('nfe_bot_pagina');
  }

  async function rodarBot() {
    baixando.value = true;
    erros.value = 0;
    localStorage.setItem('nfe_bot_ativo', 'true');
    
    if (!localStorage.getItem('nfe_bot_pagina')) {
        localStorage.setItem('nfe_bot_pagina', paginaAtual.value.toString());
    }

    while (baixando.value) {
      // Pequena espera para garantir que o DOM estabilizou após troca de página
      const linhas = Array.from(document.querySelectorAll('tr[data-chave]'));
      
      if (linhas.length === 0) {
        console.log("Aguardando tabela...");
        await sleep(500); // Reduzido
        // Tenta pegar de novo
        const retryLinhas = Array.from(document.querySelectorAll('tr[data-chave]'));
        if (retryLinhas.length === 0 && !baixando.value) break;
        total.value = retryLinhas.length > 0 ? retryLinhas.length : 0;
      } else {
        total.value = linhas.length;
      }

      console.log(`Página ${paginaAtual.value}: ${total.value} notas encontradas.`);

      for (let i = 0; i < total.value; i++) {
        if (!baixando.value) break;

        // Recaptura as linhas a cada iteração para evitar referência perdida (Stale Element)
        const currentLinhas = Array.from(document.querySelectorAll('tr[data-chave]'));
        const row = currentLinhas[i] as HTMLElement;
        
        if (!row) continue;

        progresso.value = i + 1;

        // Scroll mais rápido
        row.scrollIntoView({ behavior: 'auto', block: 'center' });
        await sleep(100); // Reduzido de 250 para 100

        const trigger = row.querySelector('a.icone-trigger') as HTMLElement;
        
        if (trigger) {
          const triggerRect = trigger.getBoundingClientRect();
          let sucessoNaNota = false;

          // --- SISTEMA DE RETRY POR NOTA (Tenta até 3x se falhar) ---
          for (let tentativaNota = 1; tentativaNota <= 3; tentativaNota++) {
            
            // Clica para abrir
            trigger.click(); 

            // Loop de busca rápida (Polling)
            // Verifica a cada 50ms, por até 1.5 segundos
            for (let check = 0; check < 30; check++) {
              await sleep(50); 
              
              const botoesVisiveis = Array.from(document.querySelectorAll('a'))
                .filter(a => {
                  const txt = a.textContent || '';
                  return txt.includes('Download XML') || txt.includes('XML');
                })
                .filter(btn => {
                  const r = btn.getBoundingClientRect();
                  const s = window.getComputedStyle(btn);
                  return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0';
                });

              if (botoesVisiveis.length > 0) {
                // Seleção por proximidade
                const oMelhorBotao = botoesVisiveis.reduce((prev, curr) => {
                  const rPrev = prev.getBoundingClientRect();
                  const rCurr = curr.getBoundingClientRect();
                  const distPrev = Math.abs(rPrev.top - triggerRect.top);
                  const distCurr = Math.abs(rCurr.top - triggerRect.top);
                  return distCurr < distPrev ? curr : prev;
                });

                const distFinal = Math.abs(oMelhorBotao.getBoundingClientRect().top - triggerRect.top);
                
                // Se achou o botão perto
                if (distFinal < 300) { // Aumentei margem de segurança
                  const rect = oMelhorBotao.getBoundingClientRect();
                  const x = Math.floor(rect.left + rect.width / 2);
                  const y = Math.floor(rect.top + rect.height / 2);

                  // CLIQUE!
                  // @ts-ignore
                  chrome.runtime.sendMessage({ action: "clique_fisico", x, y });
                  sucessoNaNota = true;
                  break; // Sai do loop de verificação (check)
                }
              }
            }

            if (sucessoNaNota) {
              break; // Sai do loop de tentativaNota
            } else {
              // Se falhou, fecha o menu (clica no body), espera um pouco e tenta de novo
              console.warn(`Falha na nota ${i+1} (Tentativa ${tentativaNota}/3). Reiniciando menu...`);
              document.body.click(); 
              await sleep(300); 
            }
          }

          if (!sucessoNaNota) {
            console.error(`ERRO FATAL: Não foi possível baixar a nota ${i+1} após 3 tentativas.`);
            erros.value++;
          }
        }
 
        // Espera o download iniciar.
        // Reduzi de 2000 para 800. Se sua internet for lenta, aumente para 1000.
        // Menos que isso pode cancelar o download se fechar o menu rápido demais.
        await sleep(300); 
        
        // Fecha menu
        document.body.click();
        await sleep(150); // Reduzido
      }

      if (!baixando.value) break;

      // --- PAGINAÇÃO ---
      console.log("Indo para próxima página...");
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }); // Instant é mais rápido que smooth
      await sleep(300);

      const linksPaginacao = Array.from(document.querySelectorAll('.pagination a, .paginacao a'));
      
      const btnProxima = linksPaginacao.find(a => {
        const title = a.getAttribute('data-original-title') || a.getAttribute('title') || '';
        if (title.toLowerCase().includes('próxima') || title.toLowerCase().includes('next')) return true;
        const icon = a.querySelector('i.fa-angle-right');
        if (icon) return true;
        return false;
      });

      if (btnProxima) {
        const parentLi = btnProxima.closest('li');
        
        // Verificações de bloqueio
        const temClasseDisabled = 
          (parentLi && parentLi.classList.contains('disabled')) || 
          btnProxima.classList.contains('disabled');

        const estiloBtn = window.getComputedStyle(btnProxima);
        const estiloLi = parentLi ? window.getComputedStyle(parentLi) : null;
        
        const isVisualmenteBloqueado = 
          estiloBtn.cursor === 'not-allowed' || 
          estiloBtn.pointerEvents === 'none' ||
          (estiloLi && estiloLi.cursor === 'not-allowed') ||
          (estiloLi && estiloLi.pointerEvents === 'none');

        if (temClasseDisabled || isVisualmenteBloqueado) {
          console.log("Fim da lista.");
          pararBot(); 
          alert(`Processo concluído! ${erros.value > 0 ? `Atenção: ${erros.value} notas falharam.` : '100% Sucesso.'}`);
          break;
        }

        const rect = btnProxima.getBoundingClientRect();
        if (rect.width > 0) {
          const x = Math.floor(rect.left + rect.width / 2);
          const y = Math.floor(rect.top + rect.height / 2);
          
          paginaAtual.value++;
          localStorage.setItem('nfe_bot_pagina', paginaAtual.value.toString());

          // @ts-ignore
          chrome.runtime.sendMessage({ action: "clique_fisico", x, y });
          
          // Espera carregamento da página (Ajax ou Reload)
          // Se for reload, o script reinicia. Se for ajax, esperamos.
          await sleep(3000); 
        } else {
          break;
        }

      } else {
        pararBot();
        alert('Fim das páginas.');
        break;
      }
    }
  }
</script>

<template>
  <div class="fixed bottom-10 right-10 z-[99999] p-[24px] bg-white border-solid border-2 border-emerald-500 rounded-[16px] shadow-2xl w-[350px] pointer-events-auto text-[16px] leading-normal font-sans">
    <div class="flex flex-col gap-[16px]">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-[8px]">
           <h2 class="font-bold text-gray-800 text-[18px]">NFS-e Auto</h2>
           <span class="text-[12px] bg-gray-200 px-[8px] py-[4px] rounded text-gray-600 font-mono">Pág: {{ paginaAtual }}</span>
        </div>
        <span v-if="erros > 0" class="text-[12px] bg-red-100 text-red-600 px-[8px] py-[4px] rounded font-bold">Falhas: {{ erros }}</span>
      </div>

      <div v-if="baixando" class="text-[14px] text-gray-600">
        Processando: <b>{{ progresso }} de {{ total }}</b>
        <div class="w-full bg-gray-100 h-[8px] rounded-full mt-[8px] overflow-hidden">
          <div class="bg-emerald-500 h-full transition-all duration-300" :style="{ width: total > 0 ? (progresso/total)*100 + '%' : '0%' }"></div>
        </div>
      </div>

      <button 
        @click="baixando ? pararBot() : rodarBot()"
        :class="baixando ? 'bg-red-500 hover:bg-red-600' : 'bg-emerald-600 hover:bg-emerald-700'"
        class="w-full py-[12px] rounded-[12px] font-bold shadow-md active:scale-95 transition-all text-white text-[16px]"
      >
        {{ baixando ? 'PARAR AGORA' : 'BAIXAR TODAS' }}
      </button>
    </div>
  </div>
</template>