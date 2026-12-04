# n8n-nodes-whazing-api

Community node oficial em português do Brasil para integração completa da **API Whazing** no **n8n**, cobrindo mensagens (Baileys, API Oficial e API PLUS), Instagram, etiquetas, atendimentos, contatos, catálogo, cobranças, Kanban Pro, agenda, agendamentos, SMS e API Admin (empresas, faturas e NFS-e).

---

## Versão atual

- **1.0.16** — 01/12/2026
- **18 recursos integrados** em conformidade com as coleções Postman da API do Canal e da API Admin.
- **100% em português do Brasil (ABNT2)** nas interfaces, rótulos, descrições e mensagens de erro.
- **100% compatível com o linter oficial do n8n** (`npx eslint nodes credentials` sem erros ou avisos) e tipagem TypeScript estrita.
- **100% retrocompatível** com workflows em produção criados em versões anteriores.

Consulte o registro detalhado da versão atual em [`UPDATE_CHANGELOG.md`](UPDATE_CHANGELOG.md).

---

## Recursos disponíveis (18 módulos)

| Recurso | Descrição |
|---|---|
| **Mensagens › Baileys** | Envio de texto, arquivo (URL, Base64 ou upload binário), sticker (upload binário, Base64 ou URL), botões, localização, contato e envio via parâmetros, com suporte opcional a `telegramThreadId`. |
| **Mensagens › API Oficial** | Botões, botões com imagem/vídeo/documento, listas, links CTA, carrossel (imagem por Base64, upload binário ou URL), templates com ou sem parâmetros e solicitação de localização (Meta/WABA). |
| **Mensagens › API PLUS** | Botões, botões dinâmicos, listas, links CTA, carrossel (imagem por Base64, upload binário ou URL, com botões de resposta, URL, ligação e copiar), botão Pix e solicitação de pagamento. |
| **Instagram** | Resposta pública a comentários e envio de mensagem privada (Direct) para quem comentou. |
| **Etiqueta** | Listagem (todas, apenas ativas ou apenas inativas), criação, consulta, atualização parcial e exclusão de etiquetas (`/tags`). |
| **Ticket** | Criação, consulta por número ou ID, alteração de fila, atendente, status, chatbot e listagem paginada de mensagens do ticket. |
| **Anotações (Ticket Notes)** | Criação, consulta, exclusão e listagem de anotações internas por ticket ou contato, com menções a usuários e equipes. |
| **Contato** | Criação, atualização, consulta, validação de número WhatsApp, gestão de CRM, follow-up, tags, carteiras e listagem de lanes do CRM. |
| **Canal** | Status da conexão, geração de QR Code, listagem de grupos WhatsApp, desconexão e reinício de sessão. |
| **Catálogo** | Gestão de catálogos, produtos, upload de imagens (upload binário, Base64 ou URL), coleções e links públicos da vitrine (22 operações). |
| **Cobrança** | Cobranças, orçamentos, links de pagamento, envio no WhatsApp, baixa manual, eventos, pagamentos, avisos e recorrências (22 operações). |
| **Kanban Pro** | Boards, colunas, cards (bot e atualização avançada), checklists e reordenação. |
| **Agenda** | Calendários, profissionais, serviços e criação, consulta, listagem, atualização e cancelamento de compromissos. |
| **Agendamento De Mensagem** | Criação (texto, mídia via upload binário/URL/Base64, template oficial ou botões), consulta, listagem e cancelamento de mensagens agendadas. |
| **SMS** | Envio direto de mensagens via SMS (`/sendsms`). |
| **Admin** | Gestão multi-tenant de empresas (criação, edição parcial com notas internas e permissões de menu), planos, renovação e usuários (API Admin). |
| **Fatura** | Listagem, cobranças avulsas, geração de QR Code/PIX, baixa manual, edição, exclusão e recriação de faturas (API Admin). |
| **NFS-E** | Dados fiscais, agendamento/emissão, autorização, cancelamento, sincronização, consultas e download de PDF/XML (API Admin). |

---

## Configuração de credenciais

Ao configurar a credencial **Whazing API** no n8n:

- **URL Base** *(obrigatório)*: endereço base da API do canal (ex.: `https://api.galaxychat.com.br/v1/api`, sem barra no final).
- **Token Da API** *(obrigatório)*: token Bearer do canal configurado no Whazing.
- **URL Admin**, **ID Da API Admin** e **Token Admin** *(opcionais)*: necessários apenas para os recursos **Admin**, **Fatura** e **NFS-E**.

---

## Pré-requisitos e instalação local

- **Node.js** v22 ou superior e **npm**.

```bash
# 1. Instalar dependências
npm install

# 2. Compilar TypeScript e copiar ativos estáticos para dist/
npm run build
```

---

## Comandos úteis para desenvolvimento e verificação

| Comando | Finalidade |
|---|---|
| `npm run build` | Compila os arquivos TypeScript e gera a pasta `dist/` via `n8n-node build`. |
| `npm run dev` | Inicia o n8n em modo de desenvolvimento com hot reload (`n8n-node dev`). |
| `./iniciar_whazing.bat` | Script Windows com hot reload (`tsc --watch` + `nodemon` + `n8n start` na porta `5678`). |
| `npx tsc --noEmit` | Verifica a tipagem TypeScript estrita sem emitir arquivos. |
| `npx eslint nodes credentials` | Executa a verificação de regras do ESLint e diretrizes do n8n. |
| `node --test test/whazing.spec.mjs` | Executa a suíte de testes unitários e de regressão do node. |

---

## Licença

[MIT](LICENSE.md)
