# Sorteio de Vagas — Condomínio

App de página única (PWA): formulário público de inscrição (com telefone e upload do
documento do veículo) + painel do síndico para rodar o sorteio, gerar PDF, enviar por
e-mail e convidar colaboradores.

**Site publicado:** https://ailtonito.github.io/SorteioVaga

## Arquivos

Vão para o repositório do GitHub Pages (`SorteioVaga`), sem nenhuma senha ou segredo:

- `index.html` — estrutura das duas telas (form público / admin)
- `app.js` — Firebase init, roteamento, regras, formulário e upload
- `admin.js` — painel do síndico (login, sorteio, PDF, e-mail, pasta do Drive, colaboradores)
- `sorteio.js` — regras do sorteio (puro JS, sem dependências)
- `firebase-config.js` — **suas chaves públicas** do Firebase e EmailJS (são chaves de
  cliente, feitas para ficar no navegador — a segurança real vem das regras do Firestore/Storage)
- `manifest.json` / `sw.js` — deixam o app instalável (PWA)

A pasta `functions-deploy-separadamente/` **NÃO vai para esse repositório**. Ela contém
a Cloud Function que fala com o Google Drive e usa segredos reais — deploy é separado,
pelo Firebase CLI (passo 5 abaixo). Guarde essa pasta localmente ou num repositório
**privado**, nunca no `SorteioVaga` público.

## 1. Configurar o Firebase

1. **Firestore**: crie o banco em modo produção (Console → Firestore Database → Criar banco).
2. **Authentication**: ative o provedor **E-mail/senha**.
3. **Storage**: ative o Firebase Storage (Console → Storage → Começar).
4. Copie as credenciais do app web (Console → Configurações do projeto → Seus apps → `</>`
   Config) para `firebase-config.js` (`FIREBASE_CONFIG`).

### Dois papéis de acesso

- **Master** (`conselhoserra1@gmail.com`): único que liga/desliga inscrições, edita as
  regras do sorteio, roda/zera o sorteio, configura a pasta do Drive e convida colaboradores.
- **Colaborador** (síndico, membros do conselho): quem o master convidar pelo card
  "Colaboradores". Vê inscritos e resultado, e pode **validar vagas e documentos**
  (aprovar/rejeitar cada inscrito), mas não mexe nas configurações acima.

### Primeiro administrador (bootstrap)

O acesso ao painel é controlado pela coleção `admins` do Firestore — nem o master entra
sem estar nela. Como ainda não existe ninguém para se autoconvidar, crie o primeiro
manualmente:

1. Console → Firestore Database → iniciar coleção `admins`.
2. ID do documento: o e-mail em minúsculas, `conselhoserra1@gmail.com`.
3. Adicione os campos `papel` (string) = `"master"` e `convidadoPor` (string) =
   `"setup inicial"`.
4. Console → Authentication → Users → **Add user**, com esse mesmo e-mail e uma senha.

Depois disso, esse e-mail já consegue logar em `#admin` e convidar síndico/conselho como
colaboradores direto pelo painel — sem precisar mexer no Console de novo.

### Regras de segurança do Firestore

Console → Firestore Database → Regras, cole:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function dadosAdmin() {
      return get(/databases/$(database)/documents/admins/$(request.auth.token.email)).data;
    }
    function ehAdmin() {
      return request.auth != null &&
        exists(/databases/$(database)/documents/admins/$(request.auth.token.email));
    }
    function ehMaster() {
      return ehAdmin() && dadosAdmin().papel == 'master';
    }

    match /inscritos/{doc} {
      allow create: if true;                 // qualquer morador pode se inscrever
      allow read, update, delete: if ehAdmin();  // inclui master e colaborador (validação)
    }
    match /config/{doc} {
      allow read: if true;
      allow write: if ehMaster();             // regras, toggle e pasta do Drive: só master
    }
    match /sorteio/{doc} {
      allow read: if true;                    // moradores veem o resultado no grid
      allow write: if ehMaster();              // rodar/zerar sorteio: só master
    }
    match /admins/{email} {
      allow read: if ehAdmin();
      allow write: if ehMaster();              // só master convida colaborador
    }
  }
}
```

> Colaboradores conseguem editar/excluir qualquer campo de `inscritos` (não só a
> validação), porque o Firestore não faz checagem por campo de forma simples. Para um
> condomínio isso costuma ser aceitável, mas se quiser travar mais, me avise.

### Regras de segurança do Storage

Console → Storage → Regras, cole (valida tipo e tamanho do documento no próprio servidor,
não só no navegador):

```
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /documentos/{inscricaoId}/{arquivo} {
      allow create: if request.resource.size < 20 * 1024 * 1024
                    && (request.resource.contentType == 'application/pdf'
                        || request.resource.contentType.matches('image/.*'));
      allow read, delete: if request.auth != null &&
        exists(/databases/(default)/documents/admins/$(request.auth.token.email));
      allow update: if false;
    }
  }
}
```

### CORS do Storage (necessário para o GitHub Pages)

O upload é feito direto do navegador (`ailtonito.github.io`) para o Storage, então o
bucket precisa liberar esse domínio. Com o [gcloud/gsutil](https://cloud.google.com/storage/docs/gsutil_install)
instalado:

```bash
cat > cors.json << 'JSON'
[
  {
    "origin": ["https://ailtonito.github.io"],
    "method": ["GET", "PUT", "POST"],
    "maxAgeSeconds": 3600,
    "responseHeader": ["Content-Type"]
  }
]
JSON
gsutil cors set cors.json gs://SEU-PROJETO.appspot.com
```

(troque `SEU-PROJETO.appspot.com` pelo nome do bucket, que aparece no Console → Storage)

## 2. Configurar o EmailJS

1. Em emailjs.com, crie um **Email Service** (ex: conectado ao Gmail).
2. Crie um **Email Template** com as variáveis `{{to_email}}`, `{{data_sorteio}}` e
   `{{resultado_texto}}` no corpo do e-mail. O mesmo template é usado tanto para enviar o
   resultado do sorteio quanto para notificar um colaborador convidado — o texto muda
   conforme o `resultado_texto` enviado, então escreva o corpo do e-mail de forma neutra
   (ex: "Olá, {{resultado_texto}}"). Se preferir e-mails com cara diferente para cada
   caso, crie um segundo template e ajuste o `templateId` usado em `admin.js` na função
   de convite.
3. Copie a **Public Key**, o **Service ID** e o **Template ID** para `firebase-config.js`
   (`EMAILJS_CONFIG`). Ajuste `emailDestino` para `conselhoserra1@gmail.com`.

## 3. Testar localmente

```bash
npx serve .
# ou
python3 -m http.server 8080
```

Abra `http://localhost:8080` para o formulário e `http://localhost:8080/#admin` para o painel.
(Localhost não está na lista de CORS do passo 1 — para testar upload localmente, adicione
`"http://localhost:8080"` também no `cors.json`.)

## 4. Publicar no GitHub Pages

Como o site já está em https://ailtonito.github.io/SorteioVaga, basta substituir os
arquivos no repositório `SorteioVaga` por estes (mesmos nomes) e dar `git push`:

```bash
git add index.html app.js admin.js sorteio.js firebase-config.js manifest.json sw.js README.md
git commit -m "Adiciona telefone, upload de documento e colaboradores"
git push
```

**Não** inclua a pasta `functions-deploy-separadamente/` nesse commit.

## 5. Cloud Function — copiar documentos para o Google Drive do síndico

Essa parte é opcional para o app funcionar (sem ela os documentos ficam salvos no
Firebase Storage normalmente, só não são copiados automaticamente para o Drive) mas é o
que você pediu, então aqui vai o passo a passo completo:

### 5.1 Ativar o plano Blaze

Cloud Functions exige o plano **Blaze** (pré-pago) do Firebase — Console → ⚙️ →
Uso e faturamento → Modificar plano. Para o volume de um condomínio isso tende a ficar
em R$ 0/mês (dentro do nível gratuito), mas é preciso cadastrar um cartão.

### 5.2 Ativar a API do Google Drive

No [Google Cloud Console](https://console.cloud.google.com/apis/library/drive.googleapis.com),
selecione o mesmo projeto do Firebase e clique em **Ativar**.

### 5.3 Criar as credenciais OAuth

1. Console do Google Cloud → APIs e Serviços → Credenciais → **Criar credenciais** →
   **ID do cliente OAuth**.
2. Tipo de aplicativo: **App para computador (Desktop)**.
3. Copie o **Client ID** e o **Client Secret** gerados.
4. Se pedir para configurar a "Tela de consentimento OAuth" antes, escolha **Externo**,
   preencha nome do app e e-mail, e adicione `conselhoserra1@gmail.com` como usuário de
   teste (isso evita precisar publicar o app para o Google revisar).

### 5.4 Gerar o refresh token (uma vez só)

Na pasta `functions-deploy-separadamente/`:

```bash
npm install googleapis
```

Edite `get-refresh-token.js` e cole o `CLIENT_ID`/`CLIENT_SECRET` do passo anterior, depois:

```bash
node get-refresh-token.js
```

Abra o link mostrado, **faça login como conselhoserra1@gmail.com**, autorize, copie o
código que o Google mostrar e cole de volta no terminal. Guarde o `refresh_token` impresso
— é ele que dá à Cloud Function permissão para gravar no Drive dessa conta.

### 5.5 Criar a pasta e configurar no painel

1. Crie uma pasta no Google Drive de `conselhoserra1@gmail.com` (ex: "Documentos veículos —
   sorteio de vagas").
2. Abra a pasta, copie o link da barra de endereço.
3. No painel do app (`#admin` → card **Documentos dos veículos**), cole o link e clique
   em **Salvar pasta**.

### 5.6 Deploy da Cloud Function

Ainda na pasta `functions-deploy-separadamente/`:

```bash
npm install -g firebase-tools   # se ainda não tiver
firebase login
firebase use --add              # escolha o mesmo projeto do app
firebase functions:secrets:set DRIVE_CLIENT_ID
firebase functions:secrets:set DRIVE_CLIENT_SECRET
firebase functions:secrets:set DRIVE_REFRESH_TOKEN
cd functions && npm install && cd ..
firebase deploy --only functions
```

Cada `secrets:set` vai pedir para colar o valor correspondente (Client ID, Client Secret
e o refresh token gerado no passo 5.4). Eles ficam guardados no Google Secret Manager, não
em texto no código.

A partir daí, todo documento enviado por um morador é automaticamente copiado para a
pasta do Drive configurada, e o link aparece na coluna "Documento" da tabela de inscritos
no painel.

## 6. Como usar no dia a dia

1. Entre em `#admin`, faça login, e **ligue** o interruptor "Inscrições abertas".
2. Compartilhe `https://ailtonito.github.io/SorteioVaga` com os moradores. Cada um
   preenche nome, apto, telefone, se é proprietário, se já usou vaga (se sim, qual — só
   informativo) e opcionalmente anexa o documento do veículo (PDF ou imagem, até 20MB).
3. Quando quiser encerrar as inscrições, **desligue** o interruptor — o form passa a
   mostrar "Inscrições encerradas".
4. Clique em **Sorteio principal**. Quem nunca teve vaga ("novo") tem prioridade nas
   vagas; se sobrar vaga depois de sortear todos os novos, quem já teve vaga antes
   ("antigo") disputa o restante. Quem não coube vai para a **Reserva**.
5. Se alguma vaga for liberada depois, rode o **Sorteio complementar** — sorteia só quem
   ficou na reserva. A partir daí o resultado fica **travado** (ver regra abaixo).
6. Gere o **PDF** e/ou **envie por e-mail** o resultado final.
7. **Zerar resultado** apaga só o sorteio (o cadastro dos inscritos continua salvo).
8. Use o card **Colaboradores** (só o master vê) para convidar síndico e membros do
   conselho: eles recebem um e-mail (se o EmailJS estiver configurado) e criam a própria
   conta em `#admin` usando o mesmo e-mail convidado.
9. Colaboradores logados veem a tabela de inscritos com botões **Aprovar** / **Rejeitar**
   na coluna "Validação" — usam isso para conferir vaga e documento de cada morador. Não
   veem os cards de configuração (Inscrições abertas, Regras, Documentos, Colaboradores)
   nem os botões de rodar/zerar sorteio.

## Regra do sorteio (versão atual)

- Ninguém mantém a vaga anterior automaticamente. Quem já usou vaga entra no sorteio
  aleatório como qualquer outro morador — o número da vaga anterior fica só como dado
  histórico.
- Prioridade (ligada por padrão, ajustável na caixa "Regras do sorteio"): primeiro
  sorteiam-se os **novos** (nunca tiveram vaga). Se novos ≥ total de vagas, todas as
  vagas ficam com novos e nenhum antigo entra nesse ciclo. Se novos < total de vagas,
  as vagas restantes são sorteadas entre os **antigos**.
- Sem vaga disponível → reserva.
- **Sorteio complementar**: preenche vagas liberadas depois, sorteando só quem está na
  reserva (novos primeiro, se a prioridade estiver ligada). Não mexe nas vagas já
  atribuídas no sorteio principal.
- **Trava** (ligada por padrão): depois que o sorteio complementar rodar, quem já foi
  sorteado permanece com a vaga — o botão "Sorteio principal" fica bloqueado até você
  clicar em "Zerar resultado". Antes do complementar, "Sorteio principal" pode ser
  refeito livremente.

## Sobre os ícones do PWA

`manifest.json` referencia `icon-192.png` e `icon-512.png`. Adicione dois PNGs quadrados
com esses nomes na pasta (pode ser o logo do condomínio) para o app instalar com ícone
próprio no celular; sem eles o app funciona normalmente, só usa o ícone padrão do navegador.

## Observação sobre a regra "proprietário"

O campo "É proprietário?" é hoje apenas informativo (fica salvo e visível na lista do
painel), não bloqueia a inscrição. Se proprietário/inquilino deve interferir em quem
pode concorrer, me avise que ajusto a regra em `sorteio.js`.
