# Gestor de Açougue Pro

Aplicação React + TypeScript + Vite para o DOM Atacadista — Santa Cruz da Serra. Interface em português, tema grafite/verde, navegação responsiva e PWA. O arquivo `ESPECIFICACAO.txt` é o documento original de requisitos.

## 1. Executar no Windows (modo local)

Pré-requisitos: Node.js 22 (inclui npm), VS Code opcional, conexão à internet para instalar dependências. Descompacte a pasta, abra o terminal na pasta que contém `package.json` e execute:

```powershell
npm install
npm run dev
```

Abra o endereço que o Vite exibir (normalmente `http://localhost:5173`). Não abra `index.html` diretamente. Não é necessário criar conta para o modo local. Os registros e evidências ficam no IndexedDB do navegador. Este modo não possui isolamento por usuário, criptografia própria ou sincronização entre aparelhos. Use um dispositivo privado e não armazene cupons com dados pessoais sem autorização. Exporte backups regularmente em Configurações. Restaurar backup substitui os dados locais; o backup JSON contém evidências e deve ser protegido.

Para gerar a versão de produção e testar a PWA:

```powershell
npm run build
npm run preview
```

Abra o endereço exibido (normalmente `http://localhost:4173`). No Chrome/Edge, utilize o menu de instalação do navegador. Em Android, use Instalar aplicativo/Adicionar à tela inicial; no iOS, Safari > Compartilhar > Adicionar à Tela de Início. Em produção, HTTPS é obrigatório para os recursos de PWA/câmera. O service worker só é registrado no build de produção. O modo local pode trabalhar offline após o primeiro carregamento dos recursos; OCR requer modelos/recursos disponíveis e IA necessita internet. Modo Supabase exige conectividade para salvar; não existe fila offline sincronizada.

## 2. Banco de dados, autenticação e armazenamento privado (Supabase)

1. Crie um projeto Supabase e, no SQL Editor, execute em ordem `001_operacional.sql`, `002_access_requests.sql` e `003_require_totp_for_data.sql`. Revise cada migração e teste em ambiente de homologação antes de produção. A última exige TOTP/AAL2 no banco para dados operacionais e arquivos.
2. Crie a unidade e copie o UUID retornado:

```sql
insert into public.units(name) values ('DOM Atacadista - Santa Cruz da Serra') returning id;
```

3. Para manter o acesso controlado, crie o primeiro encarregado em Authentication > Users e vincule-o manualmente a `profiles` conforme o SQL abaixo. Para habilitar solicitações de novos colaboradores, as migrações 002 e 003 devem ser executadas; elas não são aplicadas automaticamente.
4. Vincule cada conta ao UUID real da unidade. Substitua os valores de exemplo:

```sql
insert into public.profiles(id, unit_id, role)
values ('UUID-REAL-DO-USUARIO', 'UUID-REAL-DA-UNIDADE', 'encarregado');
-- Para outros usuários, use role 'colaborador'.
```

5. Copie `.env.example` para `.env.local` (Windows: `Copy-Item .env.example .env.local`). Preencha `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` e `VITE_AUTH_UNIT_ID` (UUID da unidade) com valores públicos do projeto. No painel Auth, configure confirmação de e-mail, redirecionamento permitido para a URL do app e habilite signups por e-mail. O cliente mantém tokens no sessionStorage do navegador (válidos apenas durante a sessão da aba); eles continuam acessíveis ao JavaScript da página, portanto isso não substitui proteção contra XSS/CSP nem cookies HttpOnly de um backend próprio. Nunca use service_role nem chave de IA em variáveis VITE_. Reinicie o Vite.
6. A tela de login aparecerá. O encarregado administra registros; o colaborador consulta módulos operacionais e pode confirmar conclusão de tarefas. Registros de avarias, descarte, equipe e configurações estão restritos ao encarregado. As políticas RLS isolam unidades, e o bucket de evidências é privado com URLs assinadas temporárias. O log de auditoria do banco registra operações e autor. Novas contas solicitam acesso e ficam sem acesso operacional até aprovação do encarregado. No primeiro acesso de cada conta, o app exige cadastro de TOTP; as consultas e operações do banco exigem AAL2, além dos controles visuais. A aprovação cria perfil apenas como colaborador; promoção a encarregado continua sendo manual e administrativa. O link de redefinição de senha depende das URLs de redirecionamento configuradas no Supabase.

O modo local e o modo conectado usam bases separadas. Não há migração automática entre elas. Antes de uso corporativo, valide as políticas RLS com duas contas e teste backup, permissões e retenção de dados. O registro de histórico do aplicativo não é um log imutável; o log SQL registra as operações, mas não guarda conteúdo completo de antes/depois. O gerenciamento de arquivos órfãos/retention deve ser configurado antes do uso de dados sensíveis.

## 3. IA e OCR

OCR é executado com Tesseract.js (português e inglês); PDF.js renderiza páginas de PDFs no navegador. A análise aceita JPG, PNG e PDF multipágina (até 20 páginas e 15 MB por arquivo; função IA também limita volume total). Importe a foto ou use a captura de câmera traseira em celular compatível. Em desktop o navegador pode abrir o seletor em vez da câmera. OCR não garante reconhecimento perfeito; compare texto, documentos e quantidades. Linhas TD preliminares são filtradas por marca; abreviações duvidosas precisam de revisão.

A análise de notas pode usar Gemini 3.8 Flash pela cota gratuita, sem créditos OpenAI; essa cota tem limites e pode mudar. Para ativar: crie uma chave no [Google AI Studio](https://aistudio.google.com/app/apikey). No Supabase, abra o projeto, vá a **Edge Functions > Secrets**, adicione o nome `GEMINI_API_KEY`, cole a chave e salve. A função usa Gemini para notas quando esse segredo existe. Não é necessário redeploy após salvar. Também é possível usar `npx supabase secrets set GEMINI_API_KEY=SUA_CHAVE_GEMINI` no projeto já vinculado. Nunca coloque a chave em `VITE_*`, no navegador ou no Git.

A cota gratuita do Gemini é sujeita a limites de requisições e à disponibilidade do modelo. A documentação do Google informa que dados enviados no nível gratuito podem ser usados para melhorar os produtos; confirme autorização da empresa e não envie notas com dados pessoais ou comerciais sensíveis sem aprovação. Se não quiser enviar imagens a um serviço externo, o OCR local/manual continua disponível sem chave ou cobrança, mas exige conferência humana e pode errar tabelas densas. A chave OpenAI continua opcional para notas e necessária para os outros modos de IA. Qualquer análise externa só acontece quando o usuário escolhe a IA; a função verifica sessão e perfil. A IA não confirma lançamento, envio, descarte ou liberação: revise cada sugestão antes de salvar.
## 4. Recursos implementados no código

| Módulo | Operações |
|---|---|
| Painel | Indicadores derivados dos dados, atalhos, gráfico de conclusões e avisos |
| Rotina | 12 atividades iniciais, tarefas recorrentes, histórico, delegação, prazos e evidências. Pendências antigas permanecem. Novas ocorrências são materializadas ao abrir o app e durante a execução. Horário de faxina: 08:30; outros horários são editáveis, sem horários presumidos. |
| Calendário | Prazos por dia, navegação mensal, criação de tarefas |
| Limpeza | Foto/OCR/IA opcional, revisão manual, fotos antes/depois; cadastro gera tarefa recorrente vinculada |
| CGO | Formulários 100/112/119, confirmação de operações externas, anexos, minuta PDF e rascunho de liberação (112/119) |
| JBS | Recebimento +14 dias, inspeção por caixa, contagem por pallet e carga, prevenção de duplicidade, etiqueta PDF |
| Descarte | Documentos originais, OCR, filtro TD/linhas permitidas, sugestões editáveis, revisão, duplicidade nota/código, relatório PDF com totais por unidade e assinaturas |
| Validades | Cadastro por lote, cálculo de dias, alertas e ações |
| Colaboradores | Função, horários, folgas, férias, disponibilidade, associação por responsável |
| Relatórios | Filtros, PDF, Excel, histórico por registro |
| Configurações | Quadro inicial interpretado como 9 pessoas incluindo 1 em férias (8 disponíveis), limites de alertas e cabeçalhos de minuta/e-mail editáveis |

## 5. Publicação

Execute `npm install` e `npm run build`. Publique a pasta `dist/` em uma hospedagem estática HTTPS (por exemplo, Vercel ou Netlify). Configure as duas variáveis VITE_ no ambiente de build; a função IA é publicada separadamente no Supabase. Não publique `.env.local`. A configuração Vite utiliza caminhos relativos. Teste o login, armazenamento privado, leitura de imagens, instalação PWA, OCR e exportações em dispositivos reais antes de disponibilizar ao setor.

## 6. Testes e limites desta entrega

```powershell
npm test
npm run build
```

Os 12 testes automatizados passaram e são unitários, cobrindo datas, recorrências, status, filtro TD e regras de validação. Durante a criação, o ambiente não conseguiu resolver `registry.npmjs.org` (EAI_AGAIN), portanto as dependências não puderam ser instaladas, o build Vite completo não foi executado e o preview não foi aberto/testado em navegador. A sintaxe TS/TSX foi verificada com o compilador disponível e os módulos de regras foram checados isoladamente. Não há package-lock gerado nesta entrega; execute `npm install` para gerá-lo.

Pendências explícitas para produção: provisionar Supabase, executar migração, validar RLS e testes ponta a ponta; configurar IA e testar OCR com notas reais; revisão de privacidade, retenção e sanitização/redação de documentos; testes de concorrência entre encarregados (recorrência em dois dispositivos não tem controle transacional completo); envio automático de e-mails não implementado, apenas rascunho/cópia/mailto; nenhuma integração com sistema corporativo; push em segundo plano e agendamento por horário exigem backend de Web Push e agendador, ainda não implementados. Alertas atuais são internos, calculados enquanto o app está aberto; o horário preferencial é cadastrado mas não dispara notificações sozinho. Progresso por pallet é a contagem de caixas inspecionadas, sem previsão de caixas por pallet. A disponibilidade utiliza status e período de férias, não calcula automaticamente escalas de folga a partir do texto. Edições de uma rotina de limpeza já vinculada não atualizam automaticamente a tarefa gerada; altere também a tarefa. A exclusão de registros não apaga automaticamente objetos privados do armazenamento. A revisão de IA é individual e mostra o documento no painel de análise, não é uma extração em lote com comparação por linha/página. Não existe mecanismo integrado de ocultação automática de dados pessoais. Esses pontos são limitações, não recursos entregues como concluídos.

Não se trata de software homologado pelo DOM Atacadista. Valide os modelos, fluxos e dados com a empresa antes de utilizar em produção.
