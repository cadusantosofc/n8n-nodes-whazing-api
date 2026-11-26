## 🚀 Whazing Node (n8n) - Versão 1.0.15

## 🛍 Novo Módulo de Catálogo

Novo recurso completo para gerenciamento e divulgação de produtos, integrado aos canais de atendimento.

Recursos implementados (22 operações):

- Cadastro de produtos: Criar, Consultar, Atualizar e Excluir Produto
- Upload de imagem do produto (direto de item binário do n8n)
- Catálogo: Listar, Consultar e Atualizar a personalização da vitrine
- Coleções: Criar, Listar, Consultar, Atualizar, Excluir, Associar e Desassociar produtos
- Link público: Criar, Listar, Consultar, Atualizar e Excluir link da vitrine
- Listagem de produtos com filtros (busca, categoria, coleção, visibilidade, ordenação e paginação)
- Suporte a preço promocional, SKU, estoque, disponibilidade, marca, moeda e imagens extras

## 💰 Novo Módulo de Cobranças

Novo módulo para gerenciamento de cobranças, orçamentos e recorrências.

Recursos implementados (22 operações):

- Orçamentos e cobranças: Criar, Editar, Detalhar, Listar e Cancelar
- Converter Orçamento em cobrança
- Envio da cobrança pelo WhatsApp (texto ou botão interativo)
- Gerar Link de Pagamento e listar formas de pagamento habilitadas
- Dar Baixa Manual (baixa de pagamento com data, meio e observação)
- Eventos e Pagamentos: Listar Eventos e Listar Pagamentos da cobrança
- Avisos: Prévia do Aviso e Enviar Aviso (lembrete, vencida, confirmação de pagamento)
- Recorrência: Criar, Detalhar, Editar, Listar, Pausar, Reativar e Encerrar
- Listar Faturas geradas por uma recorrência
- Itens da cobrança com descrição, quantidade e valor unitário (total calculado no servidor)

## ✈️ Telegram

- Tópicos em grupos: novo campo "ID Do Tópico Telegram" nos envios de texto e arquivo, permitindo enviar mensagens diretamente em um tópico específico de grupos do Telegram.

## 🔌 Canal

- Listar Grupos: novo endpoint para consultar os grupos da conexão WhatsApp.

## 🔗 Contato

- Listar Lanes Do CRM: novo endpoint para consultar as colunas (lanes) do Kanban/CRM clássico.

## 🔧 API Admin

- Menu Da Empresa: suporte à edição do menu da empresa pela API Admin (liga/desliga itens como CRM, Kanban Pro, Chat Interno, Financeiro, Campanha, entre outros), enviando apenas os itens adicionados.
- Anotações Internas: criação e atualização da anotação interna da empresa, com opção de limpar a anotação existente.
- ID De Indicação (Referral ID): novo campo opcional na criação de empresa, permitindo vincular afiliado/código de indicação.
- Atualização de Empresa parcial: a edição agora envia apenas os campos preenchidos, evitando recriar faturas abertas e sobrescrever dados não informados.
- Validação: se nenhum campo além do ID da empresa for informado na atualização, o node retorna um erro claro em português antes de chamar a API.

## 🎨 Interface e Padronização (PT-BR ABNT2)

- Corrigido o nome do recurso "Mensagens › Bailey" para "Mensagens › Baileys".
- Substituído "Get Many" por "Listar Todos Os Tickets" (mantendo o valor interno `getAll` para preservar a compatibilidade com workflows existentes).
- Corrigidos os textos com acentuação corrompida em `action` (botão, cabeçalho, dinâmico, solicitação).
- Padronizados os rótulos "Desconectar Sessão", "Baixar PDF" e "Baixar XML".
- Traduzidas as etiquetas de credenciais (URL Base, Token Da API, URL Admin, ID Da API Admin, Token Admin), mantendo os nomes internos.
- Traduzida a mensagem de erro de credencial ausente e adicionadas traduções de erro para Catálogo e Cobrança.
- Todos os recursos agora possuem descrição, organizados em ordem alfabética para configuração mais rápida.
