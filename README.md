# Veltron (Versão 2)

Um assistente virtual simples e seguro, desenvolvido em **Node.js**, que utiliza a API do **Google Gemini** para conversação. Agora com memória de contexto.

---

## 🧠 Como a memória funciona
A assistente não tem memória no servidor. Em vez disso, a página guarda a conversa no seu navegador e reenvia as mensagens recentes (até 20) em cada nova pergunta. 
*   **Limites:** Guardamos o histórico localmente e enviamos apenas o necessário para manter o contexto.
*   **Segurança:** Se usar um computador partilhado, clique sempre em **"Nova conversa"** antes de sair para limpar o histórico do navegador.

```mermaid
graph LR
    A[Navegador] -->|Mensagem + Histórico| B(Servidor Node.js)
    B -->|API Request| C[Google Gemini]
    C -->|Resposta| B
    B -->|Resposta| A
```

---

## 📦 Estrutura do Projeto
*   `server.js`: Servidor principal.
*   `src/provider.js`: Integração com a API do Gemini.
*   `src/historico.js`: Gestão e validação do histórico de conversa.
*   `public/`: Interface do usuário.
*   `test/`: Testes automatizados.

---

## 🛠️ Instalação e Execução
1. Obtenha sua chave gratuita em [Google AI Studio](https://aistudio.google.com/apikey).
2. Configure: `npm install` e crie o ficheiro `.env` com `GEMINI_API_KEY`.
3. Inicie: `npm start`. Acesse `http://localhost:3000`.

---

## 🧪 Testes
```bash
npm test
```

---

## ⚠️ Segurança Importante
**Nunca envie o arquivo `.env` para o GitHub.** Se, por engano, expor sua chave, revogue-a imediatamente no [Google AI Studio](https://aistudio.google.com/apikey).

---

## 🗺️ Roadmap
- [ ] Recursos avançados (voz, busca na web).
