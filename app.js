// ============================================================
// APP.JS — Firebase init, roteamento, regras, formulário público
// e upload de documento
// ============================================================

firebase.initializeApp(window.FIREBASE_CONFIG);
const auth = firebase.auth();
const db = firebase.firestore();
const storage = firebase.storage();

if (window.EMAILJS_CONFIG && window.EMAILJS_CONFIG.publicKey) {
  emailjs.init({ publicKey: window.EMAILJS_CONFIG.publicKey });
}

const TAMANHO_MAX_ARQUIVO = 20 * 1024 * 1024; // 20MB
const TIPOS_ACEITOS = ['application/pdf', 'image/'];

// ---------- regras (config/regras no Firestore, com fallback local) ----------
window.REGRAS = {
  totalVagas: (window.SORTEIO_CONFIG && window.SORTEIO_CONFIG.totalVagas) || 36,
  priorizarNovos: true,
  travarAposComplementar: true
};

function aplicarRegras(dados) {
  window.REGRAS = { ...window.REGRAS, ...dados };
  montarSelectQualVaga();
  carregarGridPublico();
  if (window.AdminPanel && window.AdminPanel.onRegrasAtualizadas) window.AdminPanel.onRegrasAtualizadas();
}

db.collection('config').doc('regras').onSnapshot(doc => {
  aplicarRegras(doc.exists ? doc.data() : {});
}, () => aplicarRegras({}));

// ---------- roteamento ----------
const viewForm = document.getElementById('viewForm');
const viewLogin = document.getElementById('viewLogin');
const viewAdmin = document.getElementById('viewAdmin');
const tabForm = document.getElementById('tabForm');
const tabAdmin = document.getElementById('tabAdmin');

async function verificarAdmin(email) {
  if (!email) return null;
  try {
    const doc = await db.collection('admins').doc(email.trim().toLowerCase()).get();
    if (!doc.exists) return null;
    return { papel: doc.data().papel === 'master' ? 'master' : 'colaborador', ...doc.data() };
  } catch (err) {
    console.error('Falha ao verificar autorização:', err);
    return null;
  }
}
window.verificarAdmin = verificarAdmin;

async function mostrarView() {
  const isAdminRoute = location.hash === '#admin';
  tabForm.classList.toggle('active', !isAdminRoute);
  tabAdmin.classList.toggle('active', isAdminRoute);

  if (!isAdminRoute) {
    viewForm.classList.remove('hide');
    viewLogin.classList.add('hide');
    viewAdmin.classList.add('hide');
    return;
  }
  viewForm.classList.add('hide');

  if (auth.currentUser) {
    const dadosAdmin = await verificarAdmin(auth.currentUser.email);
    if (!dadosAdmin) {
      await auth.signOut();
      viewLogin.classList.remove('hide');
      viewAdmin.classList.add('hide');
      mostrarMsg(document.getElementById('loginMsg'), 'Esse e-mail não está autorizado a acessar o painel. Peça um convite ao administrador.', 'err');
      return;
    }
    window.MEU_PAPEL = dadosAdmin.papel;
    viewLogin.classList.add('hide');
    viewAdmin.classList.remove('hide');
    if (window.AdminPanel) window.AdminPanel.carregarTudo();
  } else {
    viewLogin.classList.remove('hide');
    viewAdmin.classList.add('hide');
  }
}
window.addEventListener('hashchange', mostrarView);
auth.onAuthStateChanged(mostrarView);
mostrarView();

// ---------- grid decorativo / status público ----------
function renderSpotGrid(container, resultadoMap) {
  container.innerHTML = '';
  const total = window.REGRAS.totalVagas;
  for (let v = 1; v <= total; v++) {
    const info = resultadoMap.get(v);
    const div = document.createElement('div');
    div.className = 'spot' + (info ? ' sorted' : ' free');
    div.innerHTML = String(v).padStart(2, '0') + (info ? `<small>${info.apto}</small>` : '');
    container.appendChild(div);
  }
}
window.renderSpotGrid = renderSpotGrid;

function carregarGridPublico() {
  db.collection('sorteio').doc('atual').get().then(doc => {
    const map = new Map();
    if (doc.exists) {
      const data = doc.data();
      (data.resultado || []).forEach(r => map.set(r.vaga, r));
    }
    renderSpotGrid(document.getElementById('spotGridPublic'), map);
  }).catch(() => {
    renderSpotGrid(document.getElementById('spotGridPublic'), new Map());
  });
}

// ---------- liga/desliga inscrições ----------
db.collection('config').doc('geral').onSnapshot(doc => {
  const aberto = doc.exists ? doc.data().inscricoesAbertas !== false : true;
  document.getElementById('cardForm').style.display = aberto ? 'block' : 'none';
  document.getElementById('cardFormClosed').style.display = aberto ? 'none' : 'block';
  const toggle = document.getElementById('toggleInscricoes');
  if (toggle) toggle.checked = aberto;
}, () => {
  document.getElementById('cardForm').style.display = 'block';
  document.getElementById('cardFormClosed').style.display = 'none';
});

// ---------- select "qual vaga" ----------
function montarSelectQualVaga() {
  const qualVagaSelect = document.getElementById('qualVaga');
  const atual = qualVagaSelect.value;
  qualVagaSelect.innerHTML = '';
  for (let v = 1; v <= window.REGRAS.totalVagas; v++) {
    const opt = document.createElement('option');
    opt.value = v;
    opt.textContent = 'Vaga ' + v;
    qualVagaSelect.appendChild(opt);
  }
  if (atual) qualVagaSelect.value = atual;
}

document.querySelectorAll('input[name=usouVaga]').forEach(input => {
  input.addEventListener('change', () => {
    document.getElementById('qualVagaWrap').classList.toggle('field-hidden', input.value !== 'sim' || !input.checked);
  });
});

// ---------- upload do documento do veículo ----------
let arquivoSelecionado = null;

document.getElementById('uploadBox').addEventListener('click', () => {
  document.getElementById('arquivoDocumento').click();
});

document.getElementById('arquivoDocumento').addEventListener('change', (e) => {
  const file = e.target.files[0];
  const box = document.getElementById('uploadBox');
  const nomeEl = document.getElementById('uploadFilename');
  const labelEl = document.getElementById('uploadLabel');

  if (!file) { arquivoSelecionado = null; return; }

  const tipoOk = TIPOS_ACEITOS.some(t => file.type.startsWith(t));
  if (!tipoOk) {
    mostrarMsg(formMsg, 'Arquivo inválido: envie apenas PDF ou imagem.', 'err');
    e.target.value = '';
    arquivoSelecionado = null;
    return;
  }
  if (file.size > TAMANHO_MAX_ARQUIVO) {
    mostrarMsg(formMsg, 'Arquivo maior que 20MB. Escolha um arquivo menor.', 'err');
    e.target.value = '';
    arquivoSelecionado = null;
    return;
  }

  arquivoSelecionado = file;
  box.classList.add('has-file');
  labelEl.style.display = 'none';
  nomeEl.style.display = 'block';
  nomeEl.textContent = file.name + ' (' + (file.size / 1024 / 1024).toFixed(1) + 'MB)';
});

function uploadDocumento(inscricaoId) {
  return new Promise((resolve, reject) => {
    if (!arquivoSelecionado) { resolve(null); return; }

    const path = `documentos/${inscricaoId}/${Date.now()}_${arquivoSelecionado.name}`;
    const ref = storage.ref().child(path);
    const task = ref.put(arquivoSelecionado, { contentType: arquivoSelecionado.type });

    const barWrap = document.getElementById('uploadProgressBar');
    const barFill = document.getElementById('uploadProgressFill');
    barWrap.classList.add('show');

    task.on('state_changed',
      (snap) => {
        const pct = Math.round((snap.bytesTransferred / snap.totalBytes) * 100);
        barFill.style.width = pct + '%';
      },
      (err) => reject(err),
      () => {
        barWrap.classList.remove('show');
        resolve(path);
      }
    );
  });
}

// ---------- envio do formulário ----------
const formMsg = document.getElementById('formMsg');
function mostrarMsg(el, texto, tipo) {
  el.textContent = texto;
  el.className = 'msg show ' + tipo;
}

document.getElementById('formInscricao').addEventListener('submit', async (e) => {
  e.preventDefault();

  const nome = document.getElementById('nome').value.trim();
  const apto = document.getElementById('apto').value.trim();
  const telefone = document.getElementById('telefone').value.trim();
  const proprietarioEl = document.querySelector('input[name=proprietario]:checked');
  const usouVagaEl = document.querySelector('input[name=usouVaga]:checked');

  if (!nome || !apto || !telefone || !proprietarioEl || !usouVagaEl) {
    mostrarMsg(formMsg, 'Preencha todos os campos antes de enviar.', 'err');
    return;
  }

  const usouVaga = usouVagaEl.value === 'sim';
  const vagaAnterior = usouVaga ? Number(document.getElementById('qualVaga').value) : null;

  const btn = document.getElementById('btnEnviar');
  btn.disabled = true;
  btn.textContent = 'Enviando...';

  try {
    const docRef = await db.collection('inscritos').add({
      nome,
      apto,
      telefone,
      proprietario: proprietarioEl.value,
      usouVagaAnterior: usouVaga,
      vagaAnterior,
      documentoStorage: null,
      documentoStatus: arquivoSelecionado ? 'enviando' : 'nao_enviado',
      driveLink: null,
      criadoEm: firebase.firestore.FieldValue.serverTimestamp()
    });

    if (arquivoSelecionado) {
      btn.textContent = 'Enviando documento...';
      const storagePath = await uploadDocumento(docRef.id);
      await docRef.update({ documentoStorage: storagePath, documentoStatus: 'aguardando_drive' });
    }

    mostrarMsg(formMsg, 'Inscrição confirmada! Boa sorte no sorteio.', 'ok');
    e.target.reset();
    document.getElementById('qualVagaWrap').classList.add('field-hidden');
    document.getElementById('uploadBox').classList.remove('has-file');
    document.getElementById('uploadLabel').style.display = 'block';
    document.getElementById('uploadFilename').style.display = 'none';
    arquivoSelecionado = null;
  } catch (err) {
    console.error(err);
    mostrarMsg(formMsg, 'Não foi possível enviar. Tente novamente em instantes.', 'err');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Confirmar inscrição';
  }
});

// ---------- login / criar conta de colaborador ----------
document.getElementById('btnMostrarCriarConta').addEventListener('click', () => {
  document.getElementById('loginTitulo').textContent = 'Criar conta de colaborador';
  document.getElementById('btnLogin').classList.add('hide');
  document.getElementById('btnMostrarCriarConta').classList.add('hide');
  document.getElementById('btnCriarConta').classList.remove('hide');
  document.getElementById('btnVoltarLogin').classList.remove('hide');
});

document.getElementById('btnVoltarLogin').addEventListener('click', () => {
  document.getElementById('loginTitulo').textContent = 'Área do síndico';
  document.getElementById('btnLogin').classList.remove('hide');
  document.getElementById('btnMostrarCriarConta').classList.remove('hide');
  document.getElementById('btnCriarConta').classList.add('hide');
  document.getElementById('btnVoltarLogin').classList.add('hide');
});
