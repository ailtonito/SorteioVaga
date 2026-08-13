# Sorteio de Vagas — Condomínio

App de página única (PWA): formulário público de inscrição + painel do síndico
para rodar o sorteio, gerar PDF e enviar o resultado por e-mail.

- `index.html` — estrutura das duas telas (form público / admin)
- `app.js` — Firebase init, roteamento e formulário público
- `admin.js` — painel do síndico (login, sorteio, PDF, e-mail)
- `sorteio.js` — regras do sorteio (puro JS, sem dependências)
- `firebase-config.js` — **suas chaves** do Firebase e EmailJS
- `manifest.json` / `sw.js` — deixam o app instalável (PWA)

## 1. Configurar o Firebase

Você disse que já tem projeto — só confirme estes 3 pontos:

1. **Firestore**: crie o banco em modo produção (Console → Firestore Database → Criar banco).
2. **Authentication**: ative o provedor **E-mail/senha** e crie manualmente sua conta de síndico
   (Console → Authentication → Users → Add user). É esse login que abre o painel em `#admin`.
3. **Regras de segurança** do Firestore (Console → Firestore → Regras), cole:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /inscritos/{doc} {
      allow create: if true;                    // qualquer morador pode se inscrever
      allow read, update, delete: if request.auth != null;  // só o síndico logado lê/edita
    }
    match /config/{doc} {
      allow read: if true;
      allow write: if request.auth != null;
    }
    match /sorteio/{doc} {
      allow read: if true;                       // moradores veem o resultado no grid
      allow write: if request.auth != null;
    }
  }
}
```

4. Copie as credenciais do app web (Console → Configurações do projeto → Seus apps → `</>`
   Config) para `firebase-config.js` (`FIREBASE_CONFIG`).

## 2. Configurar o EmailJS

1. Em emailjs.com, crie um **Email Service** (ex: conectado ao Gmail).
2. Crie um **Email Template** com as variáveis `{{to_email}}`, `{{data_sorteio}}` e
   `{{resultado_texto}}` no corpo do e-mail.
3. Copie a **Public Key**, o **Service ID** e o **Template ID** para `firebase-config.js`
   (`EMAILJS_CONFIG`). Ajuste `emailDestino` para o e-mail do síndico/conselho.

## 3. Testar localmente

Como é tudo estático, basta servir a pasta (não abra o `index.html` direto com `file://`,
os módulos do Firebase não carregam assim):

```bash
npx serve .
# ou
python3 -m http.server 8080
```

Abra `http://localhost:8080` para o formulário e `http://localhost:8080/#admin` para o painel.

## 4. Publicar (Firebase Hosting é o caminho mais simples)

```bash
npm install -g firebase-tools
firebase login
firebase init hosting     # aponte o "public directory" para esta pasta
firebase deploy
```

Você recebe uma URL tipo `https://SEU-PROJETO.web.app` — esse é o link que vai para os
moradores. `https://SEU-PROJETO.web.app/#admin` é o link do painel do síndico.

## 5. Como usar no dia a dia

1. Entre em `#admin`, faça login, e **ligue** o interruptor "Inscrições abertas".
2. Compartilhe o link principal com os moradores. Cada um preenche nome, apto, se é
   proprietário e se já usou vaga (se sim, qual — essa vaga fica fixa e sai do sorteio).
3. Quando quiser encerrar as inscrições, **desligue** o interruptor no painel — o form
   passa a mostrar "Inscrições encerradas" para quem acessar o link.
4. Clique em **Sorteio principal** para sortear as vagas livres entre os novos inscritos.
   Quem não coube vai para a **Reserva**.
5. Se alguma vaga fixa for liberada depois (morador desistiu, etc.), rode o
   **Sorteio complementar** para sortear só entre quem ficou na reserva.
6. Gere o **PDF** e/ou **envie por e-mail** o resultado final.
7. **Zerar resultado** apaga só o sorteio (o cadastro dos inscritos continua salvo) —
   use isso para recomeçar em um novo ciclo, sem perder o histórico de quem já usou vaga.

## Sobre os ícones do PWA

`manifest.json` referencia `icon-192.png` e `icon-512.png`. Adicione dois PNGs quadrados
com esses nomes na pasta (pode ser o logo do condomínio) para o app instalar com ícone
próprio no celular; sem eles o app funciona normalmente, só usa o ícone padrão do navegador.

## Observação sobre a regra "proprietário"

O campo "É proprietário?" é hoje apenas informativo (fica salvo e visível na lista do
painel), não bloqueia a inscrição — a planilha original não tinha essa restrição. Se
proprietário/inquilino deve interferir em quem pode concorrer, me avise que ajusto a
regra em `sorteio.js`.
