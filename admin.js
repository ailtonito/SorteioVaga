// ============================================================
// ADMIN.JS — painel do síndico
// ============================================================

function mostrarMsgAdmin(id, texto, tipo) {
  const el = document.getElementById(id);
  el.textContent = texto;
  el.className = 'msg show ' + tipo;
}

// ---------- login / logout ----------
document.getElementById('btnLogin').addEventListener('click', async () => {
  const email = document.getElementById('loginEmail').value.trim();
  const senha = document.getElementById('loginSenha').value;
  if (!email || !senha) {
    mostrarMsgAdmin('loginMsg', 'Informe e-mail e senha.', 'err');
    return;
  }
  try {
    await auth.signInWithEmailAndPassword(email, senha);
  } catch (err) {
    mostrarMsgAdmin('loginMsg', 'Login inválido: ' + err.message, 'err');
  }
});

document.getElementById('btnLogout').addEventListener('click', async () => {
  await auth.signOut();
  location.hash = '';
});

// ---------- liga/desliga inscrições ----------
document.getElementById('toggleInscricoes').addEventListener('change', async (e) => {
  await db.collection('config').doc('geral').set({ inscricoesAbertas: e.target.checked }, { merge: true });
});

// ---------- caixa de regras ----------
function preencherFormRegras() {
  document.getElementById('regraTotalVagas').value = window.REGRAS.totalVagas;
  document.getElementById('regraPriorizarNovos').checked = window.REGRAS.priorizarNovos !== false;
  document.getElementById('regraTravar').checked = window.REGRAS.travarAposComplementar !== false;
}

document.getElementById('btnSalvarRegras').addEventListener('click', async () => {
  const totalVagas = Math.max(1, parseInt(document.getElementById('regraTotalVagas').value, 10) || 36);
  const priorizarNovos = document.getElementById('regraPriorizarNovos').checked;
  const travarAposComplementar = document.getElementById('regraTravar').checked;

  await db.collection('config').doc('regras').set(
    { totalVagas, priorizarNovos, travarAposComplementar },
    { merge: true }
  );
  mostrarMsgAdmin('regrasMsg', 'Regras salvas. Já valem para o próximo sorteio.', 'ok');
});

// ---------- carregar dados ----------
let inscritosCache = [];
let sorteioTravado = false;

async function carregarInscritos() {
  const snap = await db.collection('inscritos').orderBy('criadoEm', 'asc').get();
  inscritosCache = snap.docs.map(d => ({ id: d.id, ...d.data() }));

  document.getElementById('countInscritos').textContent = inscritosCache.length;

  const tbody = document.querySelector('#tabelaInscritos tbody');
  tbody.innerHTML = '';
  inscritosCache.forEach(p => {
    const tr = document.createElement('tr');
    const situacao = p.usouVagaAnterior
      ? `<span class="badge antigo">Já teve vaga (${p.vagaAnterior}) — concorre</span>`
      : `<span class="badge novo">Novo — prioridade</span>`;
    tr.innerHTML = `<td>${p.nome}</td><td>${p.apto}</td><td>${p.proprietario === 'sim' ? 'Sim' : 'Não'}</td><td>${situacao}</td>`;
    tbody.appendChild(tr);
  });
}

function atualizarEstadoBotoes() {
  const btnPrincipal = document.getElementById('btnSorteioPrincipal');
  const avisoTravado = document.getElementById('avisoTravado');
  const travaAtiva = sorteioTravado && window.REGRAS.travarAposComplementar !== false;
  btnPrincipal.disabled = travaAtiva;
  avisoTravado.style.display = travaAtiva ? 'block' : 'none';
}

async function carregarResultado() {
  const doc = await db.collection('sorteio').doc('atual').get();
  const resultado = doc.exists ? (doc.data().resultado || []) : [];
  const reserva = doc.exists ? (doc.data().reserva || []) : [];
  sorteioTravado = doc.exists ? !!doc.data().travado : false;
  atualizarEstadoBotoes();

  const map = new Map();
  resultado.forEach(r => map.set(r.vaga, r));
  renderSpotGrid(document.getElementById('spotGridAdmin'), map);

  const cardResultado = document.getElementById('cardResultado');
  cardResultado.style.display = resultado.length ? 'block' : 'none';

  const tbody = document.querySelector('#tabelaResultado tbody');
  tbody.innerHTML = '';
  resultado.forEach(r => {
    const tr = document.createElement('tr');
    const tag = r.grupo === 'antigo' ? '<span class="badge antigo">antigo</span>' : '<span class="badge novo">novo</span>';
    tr.innerHTML = `<td class="vaga">${String(r.vaga).padStart(2, '0')}</td><td>${r.nome}</td><td>${r.apto}</td><td>${tag}</td>`;
    tbody.appendChild(tr);
  });

  const reservaWrap = document.getElementById('reservaWrap');
  const tbodyReserva = document.querySelector('#tabelaReserva tbody');
  tbodyReserva.innerHTML = '';
  if (reserva.length) {
    reservaWrap.style.display = 'block';
    reserva.forEach(r => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${r.nome}</td><td>${r.apto}</td>`;
      tbodyReserva.appendChild(tr);
    });
  } else {
    reservaWrap.style.display = 'none';
  }

  return { resultado, reserva };
}

async function carregarTudo() {
  preencherFormRegras();
  await carregarInscritos();
  await carregarResultado();
}
window.AdminPanel = {
  carregarTudo,
  onRegrasAtualizadas: () => { preencherFormRegras(); atualizarEstadoBotoes(); }
};

// ---------- rodar sorteio principal ----------
document.getElementById('btnSorteioPrincipal').addEventListener('click', async () => {
  if (sorteioTravado && window.REGRAS.travarAposComplementar !== false) {
    mostrarMsgAdmin('sorteioMsg', 'O resultado está travado (sorteio complementar já rodou). Use "Zerar resultado" antes de sortear de novo.', 'err');
    return;
  }
  if (!inscritosCache.length) await carregarInscritos();
  if (!confirm('Rodar o sorteio principal com os inscritos atuais? Isso substitui qualquer resultado existente.')) return;

  const opcoes = { priorizarNovos: window.REGRAS.priorizarNovos !== false };
  const { resultado, reserva } = Sorteio.gerarSorteioPrincipal(inscritosCache, window.REGRAS.totalVagas, opcoes);
  await db.collection('sorteio').doc('atual').set({
    resultado, reserva, travado: false, atualizadoEm: firebase.firestore.FieldValue.serverTimestamp()
  });
  await carregarResultado();
  mostrarMsgAdmin('sorteioMsg', `Sorteio principal concluído: ${resultado.length} vaga(s) atribuída(s), ${reserva.length} na reserva.`, 'ok');
});

// ---------- rodar sorteio complementar ----------
document.getElementById('btnSorteioComplementar').addEventListener('click', async () => {
  const doc = await db.collection('sorteio').doc('atual').get();
  if (!doc.exists || !(doc.data().reserva || []).length) {
    mostrarMsgAdmin('sorteioMsg', 'Não há ninguém na reserva para o sorteio complementar.', 'info');
    return;
  }
  if (!confirm('Rodar o sorteio complementar entre quem está na reserva? As vagas já sorteadas ficam como estão e o resultado passa a ficar travado.')) return;

  const data = doc.data();
  const opcoes = { priorizarNovos: window.REGRAS.priorizarNovos !== false };
  const { resultado, reserva } = Sorteio.gerarSorteioComplementar(data.resultado || [], data.reserva || [], window.REGRAS.totalVagas, opcoes);
  await db.collection('sorteio').doc('atual').set({
    resultado, reserva, travado: true, atualizadoEm: firebase.firestore.FieldValue.serverTimestamp()
  });
  await carregarResultado();
  mostrarMsgAdmin('sorteioMsg', `Sorteio complementar concluído: ${reserva.length} ainda na reserva. Resultado travado.`, 'ok');
});

// ---------- zerar resultado ----------
document.getElementById('btnResetSorteio').addEventListener('click', async () => {
  if (!confirm('Isso apaga o resultado atual do sorteio (os inscritos continuam salvos). Confirmar?')) return;
  await db.collection('sorteio').doc('atual').delete();
  await carregarResultado();
  mostrarMsgAdmin('sorteioMsg', 'Resultado apagado.', 'info');
});

// ---------- gerar PDF ----------
document.getElementById('btnGerarPdf').addEventListener('click', async () => {
  const doc = await db.collection('sorteio').doc('atual').get();
  if (!doc.exists) return;
  const { resultado = [], reserva = [] } = doc.data();

  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF();
  const dataHoje = new Date().toLocaleDateString('pt-BR');

  pdf.setFontSize(16);
  pdf.text('Resultado do Sorteio de Vagas', 14, 18);
  pdf.setFontSize(10);
  pdf.text(`Gerado em ${dataHoje}`, 14, 25);

  let y = 36;
  pdf.setFontSize(12);
  pdf.text('Vaga', 14, y);
  pdf.text('Nome', 34, y);
  pdf.text('Apto', 150, y);
  y += 4;
  pdf.line(14, y, 196, y);
  y += 6;
  pdf.setFontSize(10);

  resultado.forEach(r => {
    if (y > 280) { pdf.addPage(); y = 20; }
    pdf.text(String(r.vaga).padStart(2, '0'), 14, y);
    pdf.text(String(r.nome).substring(0, 55), 34, y);
    pdf.text(String(r.apto), 150, y);
    y += 6;
  });

  if (reserva.length) {
    y += 6;
    pdf.setFontSize(12);
    pdf.text('Reserva', 14, y);
    y += 6;
    pdf.setFontSize(10);
    reserva.forEach(r => {
      if (y > 280) { pdf.addPage(); y = 20; }
      pdf.text(String(r.nome).substring(0, 55), 14, y);
      pdf.text(String(r.apto), 150, y);
      y += 6;
    });
  }

  pdf.save(`resultado-sorteio-vagas-${Date.now()}.pdf`);
  mostrarMsgAdmin('resultadoMsg', 'PDF baixado.', 'ok');
});

// ---------- enviar por e-mail ----------
document.getElementById('btnEnviarEmail').addEventListener('click', async () => {
  const doc = await db.collection('sorteio').doc('atual').get();
  if (!doc.exists) return;
  const { resultado = [], reserva = [] } = doc.data();

  const linhas = resultado.map(r => `Vaga ${String(r.vaga).padStart(2, '0')} — ${r.nome} (Apto ${r.apto})`);
  if (reserva.length) {
    linhas.push('', 'Reserva:');
    reserva.forEach(r => linhas.push(`${r.nome} (Apto ${r.apto})`));
  }

  const cfg = window.EMAILJS_CONFIG;
  if (!cfg || !cfg.serviceId || cfg.serviceId === 'COLE_AQUI') {
    mostrarMsgAdmin('resultadoMsg', 'Configure o EmailJS em firebase-config.js antes de enviar.', 'err');
    return;
  }

  const btn = document.getElementById('btnEnviarEmail');
  btn.disabled = true;
  btn.textContent = 'Enviando...';

  try {
    await emailjs.send(cfg.serviceId, cfg.templateId, {
      to_email: cfg.emailDestino,
      data_sorteio: new Date().toLocaleDateString('pt-BR'),
      resultado_texto: linhas.join('\n')
    });
    mostrarMsgAdmin('resultadoMsg', `E-mail enviado para ${cfg.emailDestino}.`, 'ok');
  } catch (err) {
    console.error(err);
    mostrarMsgAdmin('resultadoMsg', 'Falha ao enviar e-mail: ' + (err.text || err.message || err), 'err');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Enviar por e-mail';
  }
});
