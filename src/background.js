chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "clique_fisico") {
    const tabId = sender.tab.id;
    const protocolVersion = "1.3";

    // Função auxiliar para enviar o clique
    const executarClique = () => {
      // 1. Pressiona o botão esquerdo
      chrome.debugger.sendCommand({ tabId }, "Input.dispatchMouseEvent", {
        type: "mousePressed",
        x: message.x,
        y: message.y,
        button: "left",
        clickCount: 1
      }, () => {
        // 2. Solta o botão esquerdo
        chrome.debugger.sendCommand({ tabId }, "Input.dispatchMouseEvent", {
          type: "mouseReleased",
          x: message.x,
          y: message.y,
          button: "left",
          clickCount: 1
        }, () => {
          // Opcional: Detach automático se quiser limpar a barra amarela depois
          // mas para loops rápidos, é melhor deixar anexado.
        });
      });
    };

    // Tenta anexar. Se der erro (já anexado), executa o clique mesmo assim.
    chrome.debugger.attach({ tabId }, protocolVersion, () => {
      if (chrome.runtime.lastError) {
        // Se o erro for "Already attached", prosseguimos. Se for outro, logamos.
        if (chrome.runtime.lastError.message.includes("attached")) {
          executarClique();
        } else {
          console.error("Erro ao anexar debugger:", chrome.runtime.lastError.message);
        }
      } else {
        executarClique();
      }
    });
  }
});