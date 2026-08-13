// ============================================================
// APP.JS — Firebase init, roteamento e formulário público
// ============================================================

firebase.initializeApp(window.FIREBASE_CONFIG);
const auth = firebase.auth();
const db = firebase.firestore();

const TOTAL_VAGAS = (window.SORTEIO_CONFIG && window.SORTEIO_CONFIG.totalVagas) || 36;

if (window.EMAILJS_CONFIG && window.EMAILJS_CONFIG.publicKey) {
  emailjs.init({ publicKey: window.EMAILJS_CONFIG.publicKey });
}

// ---------- roteamento ----------
const viewForm = document.getElementById('viewForm');
const viewLogin = document.getElementById('viewLogin');
const viewAdmin = document.getElementById('viewAdmin');
const tabForm = document.getElementById('tabForm');
const tabAdmin = document.getElementById('tabAdmin');

function mostrarView() {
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
  for (let v = 1; v <= TOTAL_VAGAS; v++) {
    const info = resultadoMap.get(v);
    const div = document.createElement('div');
    div.className = 'spot' + (info ? ' ' + info.tipo : ' free');
    div.innerHTML = String(v).padStart(2, '0') + (info ? `<small>${info.apto}</small>` : '');
    container.appendChild(div);
  }
}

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
carregarGridPublico();

// ---------- liga/desliga inscrições ----------
db.collection('config').doc('geral').onSnapshot(doc => {
  const aberto = doc.exists ? doc.data().inscricoesAbertas !== false : true;
  document.getElementById('cardForm').style.display = aberto ? 'block' : 'none';
  document.getElementById('cardFormClosed').style.display = aberto ? 'none' : 'block';
  const toggle = document.getElementById('toggleInscricoes');
  if (toggle) toggle.checked = aberto;
}, () => {
  // se o doc/config ainda não existe ou faltam permissões, assume aberto
  document.getElementById('cardForm').style.display = 'block';
  document.getElementById('cardFormClosed').style.display = 'none';
});

// ---------- select "qual vaga" ----------
const qualVagaSelect = document.getElementById('qualVaga');
for (let v = 1; v <= TOTAL_VAGAS; v++) {
  const opt = document.createElement('option');
  opt.value = v;
  opt.textContent = 'Vaga ' + v;
  qualVagaSelect.appendChild(opt);
}

document.querySelectorAll('input[name=usouVaga]').forEach(input => {
  input.addEventListener('change', () => {
    document.getElementById('qualVagaWrap').classList.toggle('field-hidden', input.value !== 'sim' || !input.checked);
  });
});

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
  const proprietarioEl = document.querySelector('input[name=proprietario]:checked');
  const usouVagaEl = document.querySelector('input[name=usouVaga]:checked');

  if (!nome || !apto || !proprietarioEl || !usouVagaEl) {
    mostrarMsg(formMsg, 'Preencha todos os campos antes de enviar.', 'err');
    return;
  }

  const usouVaga = usouVagaEl.value === 'sim';
  const vagaAnterior = usouVaga ? Number(qualVagaSelect.value) : null;

  const btn = document.getElementById('btnEnviar');
  btn.disabled = true;
  btn.textContent = 'Enviando...';

  try {
    await db.collection('inscritos').add({
      nome,
      apto,
      proprietario: proprietarioEl.value,
      usouVagaAnterior: usouVaga,
      vagaAnterior,
      criadoEm: firebase.firestore.FieldValue.serverTimestamp()
    });
    mostrarMsg(formMsg, 'Inscrição confirmada! Boa sorte no sorteio.', 'ok');
    e.target.reset();
    document.getElementById('qualVagaWrap').classList.add('field-hidden');
  } catch (err) {
    console.error(err);
    mostrarMsg(formMsg, 'Não foi possível enviar. Tente novamente em instantes.', 'err');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Confirmar inscrição';
  }
});
