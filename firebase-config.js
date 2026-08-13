// ============================================================
// CONFIGURAÇÃO — preencha com as chaves do SEU projeto Firebase
// e da SUA conta EmailJS. Nada aqui funciona sem isso.
// ============================================================

// 1) Firebase: Console Firebase > Configurações do projeto > Seus apps > SDK setup
window.FIREBASE_CONFIG = {
  apiKey: "COLE_AQUI",
  authDomain: "COLE_AQUI.firebaseapp.com",
  projectId: "COLE_AQUI",
  storageBucket: "COLE_AQUI.appspot.com",
  messagingSenderId: "COLE_AQUI",
  appId: "COLE_AQUI"
};

// 2) EmailJS: emailjs.com > Account > API Keys / Email Services / Email Templates
window.EMAILJS_CONFIG = {
  publicKey: "COLE_AQUI",
  serviceId: "COLE_AQUI",
  templateId: "COLE_AQUI",
  // e-mail que recebe o resultado (síndico / conselho)
  emailDestino: "conselhoserra1@gmail.com"
};

// 3) Parâmetros do sorteio
window.SORTEIO_CONFIG = {
  totalVagas: 36
};
