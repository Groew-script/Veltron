# Veltron

> **Versão Beta (v2.0.0-beta)** — Este projeto encontra-se em desenvolvimento ativo. Algumas funcionalidades podem sofrer alterações, melhorias visuais ou ajustes de comportamento ao longo das próximas atualizações.

**Veltron** é um assistente pessoal inteligente construído em JavaScript (Node.js + Express no backend e HTML/CSS/JS puro no frontend), integrado com a **API do Google Gemini** para processamento de linguagem natural com respostas em tempo real.

---

## O que o Veltron faz

### Conversação & Inteligência Artificial
- **Streaming em tempo real:** As respostas são exibidas palavra a palavra à medida que são geradas pelo modelo.
- **Sugestões rápidas:** Chips iniciais para iniciar conversas sobre programação, produtividade, tecnologia e explicações técnicas.
- **Feedback nas respostas:** Botões de avaliação (*Gostei* / *Não gostei*) em cada resposta do assistente.
- **Ditado por voz:** Reconhecimento de voz integrado no navegador (`SpeechRecognition`) para enviar mensagens falando ao microfone.

### Acesso a Ficheiros e Pastas de Projeto
- **Menu flutuante no botão `+`:** Permite selecionar **ficheiros individuais** ou uma **pasta inteira de projeto**.
- **Leitura de contexto:** O Veltron lê automaticamente o conteúdo dos ficheiros de código e texto selecionados (ignorando pastas pesadas como `node_modules/` e `.git/`) e envia esse contexto junto com o teu pedido, permitindo analisar código, explicar ficheiros e ajudar no desenvolvimento.

### Produtividade no Navegador (100% Local)
Tudo é guardado localmente no `localStorage` do navegador, sem necessidade de base de dados externa:
- **Conversas:** Histórico completo de conversas, com possibilidade de criar novas conversas, alternar entre elas e gerir o histórico.
- **Lembretes:** Criação e gestão de lembretes com verificação periódica e avisos no ecrã.
- **Anotações:** Bloco de notas rápido integrado no menu lateral.
- **Configurações:** Personalização do comportamento do assistente (ex.: envio com `Enter`).
- **Tema Claro / Escuro:** Alternância rápida entre modo escuro e modo claro.
- **Sobre o Veltron:** Pop-up informativo acessível pelo menu de opções (`⋯`) com detalhes sobre o assistente, ano de criação (2026) e capacidades.

### Segurança & Arquitetura
- **Proteção da API Key:** A chave `GEMINI_API_KEY` fica exclusivamente no servidor (`.env`), nunca exposta ao cliente.
- **Rate Limiting:** Proteção contra abusos limitando o número de requisições por IP.
- **Gestão de Erros:** Tratamento de falhas de rede, respostas inválidas e limites da API.

---

## Estrutura do Projeto

```text
veltron/
├── public/               # Interface web (HTML, CSS e JavaScript)
│   ├── index.html        # Estrutura principal da aplicação
│   ├── style.css         # Estilos e temas (claro/escuro)
│   ├── app.js            # Lógica do chat, streaming, voz, anexos e pop-ups
│   └── menu.js           # Menu lateral (Conversas, Lembretes, Anotações, Configurações)
├── src/                  # Módulos do servidor
│   ├── provider.js       # Comunicação e streaming com a API do Gemini
│   ├── historico.js      # Gestão do contexto da conversa
│   └── ...               # Personalidade e utilitários
├── test/                 # Testes automatizados (node --test)
├── server.js             # Servidor Express.js e endpoints da API
├── INICIAR.bat           # Atalho para iniciar rapidamente no Windows
├── .env.example          # Exemplo de variáveis de ambiente
└── package.json          # Dependências e scripts
```

---

## Como Executar

### Pré-requisitos
- **Node.js** versão 18 ou superior
- Uma chave de API do **Google Gemini** (`GEMINI_API_KEY`)

### Passo a passo

1. **Clone o repositório:**
   ```bash
   git clone <url-do-repositorio>
   cd veltron
   ```

2. **Instale as dependências:**
   ```bash
   npm install
   ```

3. **Configure as variáveis de ambiente:**
   Copie o ficheiro `.env.example` para `.env` e adicione a sua chave:
   ```env
   GEMINI_API_KEY=sua_chave_aqui
   ```

4. **Inicie o servidor:**
   ```bash
   npm start
   ```
   *(No Windows, também pode abrir diretamente o ficheiro `INICIAR.bat`.)*

5. **Aceda no navegador:**
   ```text
   http://localhost:3000
   ```

---

## Scripts Disponíveis

- `npm start` — Inicia o servidor em `http://localhost:3000`.
- `npm test` — Executa a suíte de testes com `node --test`.
- `npm run check` — Verifica a sintaxe de todos os ficheiros `.js` do projeto.

---

## Licença

Distribuído sob a licença **MIT**. Consulte o ficheiro `package.json` para mais detalhes.
