# Registro de Atualizações — Whazing Node

## [1.0.16] — 01/12/2026

### Novos recursos, alinhamento completo com o Postman e correções de estabilidade

Esta versão adiciona os novos módulos de **Etiqueta** (`/tags`) e **Instagram** (`/instagram/comment/*`), implementa a paginação na listagem de mensagens de tickets e aplica correções importantes de payloads e blindagem de runtime mantendo **100% de retrocompatibilidade** com workflows existentes.

---

### Novidades e endpoints adicionados

#### 1. Etiqueta (`/tags` — 5 operações)
Gerenciamento completo de etiquetas da empresa autenticada:

| Operação | Método e Endpoint | Descrição |
|---|---|---|
| **Listar Etiquetas** | `GET /tags` | Lista etiquetas em ordem alfabética, com filtro opcional `isActive` (`Todas`, `Apenas Ativas` ou `Apenas Inativas`). |
| **Criar Etiqueta** | `POST /tags` | Cria etiqueta enviando `tag`, `isActive` e `color` opcional (seletor hexadecimal). |
| **Consultar Etiqueta** | `GET /tags/{tagId}` | Consulta os dados de uma etiqueta pelo ID. |
| **Atualizar Etiqueta** | `PUT /tags/{tagId}` | Atualização parcial via coleção `Campos Da Etiqueta` (`tag`, `color`, `isActive`). |
| **Excluir Etiqueta** | `DELETE /tags/{tagId}` | Exclui a etiqueta e seus vínculos com os contatos. |

#### 2. Instagram (`/instagram/comment/*` — 2 operações)
Ações sobre comentários recebidos via webhook no canal do Instagram:

| Operação | Método e Endpoint | Descrição |
|---|---|---|
| **Responder Comentário (Público)** | `POST /instagram/comment/reply` | Publica resposta visível diretamente no comentário usando `commentId` e `message`. |
| **Enviar Mensagem Privada Ao Comentário** | `POST /instagram/comment/private-reply` | Envia mensagem privada no Direct para quem comentou (`commentId` e `message`). |

#### 3. Paginação em mensagens do ticket (`GET /ticket/{id}`)
- Adicionada a coleção opcional **Paginação** (`ticketMessagePagination`) nas operações **Listar Mensagens Do Ticket (Por ID)** (`listMessages`) e **Obter Detalhes Do Ticket (Por ID)** (`get`), enviando `page` e `rowsPerPage` via query string.

---

### Correções de payloads, validações e estabilidade

- **Preservação de JIDs de grupos e LIDs em `formatPhoneNumber`:** endereços contendo `@` (`@g.us`, `@grupo`, `@lid`, `@s.whatsapp.net`) agora são mantidos intactos em vez de terem caracteres não numéricos removidos, além de aceitar valores numéricos vindos de expressões n8n.
- **Upload `formData` com resposta JSON em string:** `whazingApiRequest` agora faz `JSON.parse` automático quando o servidor devolve string JSON em envios `multipart/form-data` (com fallback `{ data: response }`).
- **Botão Pix e Solicitação de Pagamento (`API PLUS`):** removida a injeção indevida de `contents.body` em `sendPixButtonPlus` e `sendRequestPaymentPlus`, e corrigida a limpeza de rodapé para preservar `contents.footer` como string simples em `sendRequestPaymentPlus`.
- **Carrossel (`API Oficial` e `API PLUS`):** botões dos itens corrigidos para a chave `choices` (alinhada ao Postman e à documentação oficial) e adicionada a opção **Copiar** (`copy` com `copyText`).
- **Templates (`API Oficial` e `Agendamentos`):** parâmetro `parameter_name` omitido quando vazio, permitindo o uso correto de templates posicionais (`{{1}}`, `{{2}}`).
- **Validações seguras contra expressões numéricas:** introduzido `toTrimmedString` e validações equivalentes em `Whazing.node.ts`, `TagHandlers.ts` e `InstagramHandlers.ts`, evitando falhas de `.trim()` quando parâmetros de ID chegam como `number`, impedindo `''` em `setCrm`/`setFollowup` (mantendo `'0'` válido), validando destinatário em `sendLocation` e preservando o bloqueio do ID `1` no recurso `Admin`.
- **Respostas vazias (`204 No Content`):** retornos `undefined`, `null` ou `''` passam a ser normalizados para `{ success: true }` antes de `returnJsonArray`, mantendo o fluxo em execução e preservando a compatibilidade do formato de saída da versão `1.x`.
- **Tradução de erros em PT-BR:** adicionada leitura de `body.code` e mensagens específicas para erros do Instagram (`ERR_IG_COMMENT_NOT_FOUND`, `ERR_IG_PRIVATE_REPLY_ALREADY_SENT`, `ERR_IG_PRIVATE_REPLY_WINDOW`) e de etiquetas, além da preservação de `cause` nos erros relançados.
- **Conformidade ESLint:** corrigidos todos os apontamentos do `eslint-plugin-n8n-nodes-base` (0 erros e 0 avisos).
