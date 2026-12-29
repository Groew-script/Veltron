# SKILL: Arquitetura e Decisões de Engenharia

Use esta skill ao desenhar funcionalidades, estruturar módulos, avaliar acoplamento ou planear mudanças estruturais.

## Separação de camadas

| Camada | Permitido | Evitar |
|---|---|---|
| **Handlers / Rotas / UI** | Parsing, validação de entrada, chamada de serviço | SQL bruto, regra de negócio complexa |
| **Serviços / Domínio** | Regras de negócio, orquestração, políticas | Detalhes de HTTP/UI, queries diretas |
| **Repositórios / Gateways** | Acesso a dados, ficheiros, APIs externas | Decisões de negócio |
| **Infraestrutura / Config** | Conexões, variáveis de ambiente, limites | Lógica de domínio |

- **Direção de dependência:** Domínio ← Aplicação ← Infraestrutura (nunca invertida).
- **Configuração centralizada:** evita espalhar `process.env` pelo código; agrupa num único módulo de configuração com validação de obrigatórios e `.env.example`.

## Quando abstrair (e quando não)

- **Abstrai** quando existirem 3+ implementações reais, necessidade de troca (ex.: testes ou ambientes Web vs Desktop), ou fronteira externa natural (BD, API, IPC).
- **Não abstrai** com apenas 1 caso concreto, por "talvez precisemos depois", ou só para seguir um padrão.

## Dados, API e evolução

- **Base de dados:** SQLite para projetos pequenos/escrita única; PostgreSQL para concorrência moderada ou crescimento; cache (Redis) apenas quando leituras lentas justificarem.
- **Migrações:** pequenas, reversíveis (up + down) e testadas antes de qualquer mudança destrutiva.
- **Contratos de API:** respostas consistentes (`data`, `meta`, `error` com código e mensagem claros), sem vazar stack trace ou caminhos internos.
- **Escala pragmática:** prefere monólito bem modularizado antes de microserviços; mede antes de otimizar (perfil de CPU, plano de query, memória, cache).
