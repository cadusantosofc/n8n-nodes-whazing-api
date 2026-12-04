# Registro de Atualizações — Alterações Pendentes (pós-`d21a75e`)

> Este arquivo lista exclusivamente as alterações **ainda não commitadas** após o commit `d21a75e` (`1.0.16`).

---

## Novidades: Envio flexível de mídias (URL, Binário e Base64)

Mantendo os padrões anteriores (`default`) para preservar 100% de compatibilidade com workflows existentes:

- **Carrossel (`Mensagens › API Oficial` e `Mensagens › API PLUS`):**
  - Novo campo **Origem Da Imagem** (`imageSource`) por item: `Base64` *(padrão)*, `Binário (Upload)` ou `URL` (baixada e convertida automaticamente em Data URL Base64).
- **Enviar Sticker (`Mensagens › Baileys`):**
  - Novo campo **Forma De Envio** (`stickerSendMethod`): `Binário (Upload)` *(padrão)*, `Base64` ou `URL`.
- **Agendamento De Mensagem — Mídia (`Agendamentos`):**
  - Adicionado suporte a `Base64` (com campo opcional **Nome Do Arquivo**) e envio por `URL` (baixado e enviado via `multipart/form-data` no campo `media`, compatível com `POST /schedule`).
- **Enviar Imagem Do Produto (`Catálogo`):**
  - Novo campo **Forma De Envio** (`uploadImageMethod`): `Binário (Upload)` *(padrão)*, `Base64` ou `URL`.

---

## Correções de runtime e compatibilidade (n8n v2)

- **Upload `multipart/form-data` no n8n v2 (`GenericFunctions.ts`):**
  - Implementado `buildMultipartBody` para serializar `multipart/form-data` diretamente em `options.body` (`Buffer`) com `Content-Type: multipart/form-data; boundary=...` e `json: false`, resolvendo o comportamento do `httpRequestWithAuthentication` no n8n v2 que ignorava `options.formData` e causava `[400] Whazing API: É necessário fornecer apenas number ou ticketId, não ambos` no envio de sticker e demais uploads.
- **Conversão para `Buffer` real do Node.js:**
  - Adicionado `toNodeBuffer` em `downloadFileFromUrl` e `decodeBase64Input` para garantir `Buffer` nativo em uploads em memória.
- **Tradução de novos códigos de erro em PT-BR:**
  - `ERR_SESSION_NOT_AUTH_TOKEN`: Token inválido ou sessão não autenticada — verifique o Token Da API nas credenciais do Whazing.
  - `ERR_WAPP_NOT_INITIALIZED`: Conexão WhatsApp offline ou não inicializada — reconecte o canal no painel do Whazing.
  - `ERR_NO_WHATSAPP_FOUND`: Conexão WhatsApp não encontrada para esta empresa.
  - `ERR_CHANNEL_NOT_SUPPORTED_GROUPS`: Este tipo de canal não suporta listagem de grupos.
  - `ERR_FETCH_WAPP_GROUPS`: Falha ao consultar os grupos no provedor WhatsApp.
- **Documentação e testes:**
  - Atualização do `README.md` com as novas opções de mídia e adição de testes unitários em `test/whazing.spec.mjs` cobrindo Carrossel por URL/Binário, Sticker por URL e tradução de `ERR_SESSION_NOT_AUTH_TOKEN`.
