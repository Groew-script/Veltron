# Veltron

Veltron é um assistente virtual construído com JavaScript, projetado para interagir através de uma interface web, utilizando a API do Google Gemini para processamento de linguagem natural.

## Componentes Principais

- **Servidor (server.js):** Aplicação Express.js que gerencia as requisições, aplica limites de taxa (rate limiting), protege a API Key e comunica com o Gemini.
- **Provider (src/provider.js):** Gerencia a comunicação direta com a API do Gemini, tratando as requisições e a transmissão de dados em tempo real (streaming).
- **Interface Pública (public/):** Frontend simples que consome a API do Veltron para exibir a conversa e gerenciar o histórico localmente.
- **Histórico (src/historico.js):** Processa o contexto da conversa.

## Funcionalidades

- **Streaming de Respostas:** As respostas da IA são exibidas em tempo real (palavra a palavra).
- **Proteção:** A chave de API do Gemini reside exclusivamente no servidor, não sendo exposta ao cliente.
- **Rate Limiting:** Prevenção de abusos limitando o número de perguntas por IP.
- **Gestão de Erros:** Tratamento robusto de falhas na API e requisições malformadas.

## Como Executar

1. Instale as dependências: `npm install`
2. Configure o arquivo `.env` com a sua `GEMINI_API_KEY`.
3. Inicie o servidor: `npm start`
4. Acesse em: `http://localhost:3000`
