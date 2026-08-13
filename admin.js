// ============================================================
// ADMIN.JS — painel do síndico
// ============================================================

function mostrarMsgAdmin(id, texto, tipo) {
  const el = document.getElementById(id);
  el.textContent = texto;
  el.className = 'msg show ' + tipo;
}

function normalizarEmail(email) {
  return email.trim().toLowerCase();
}

// ---------- login ----------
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

// ---------- criar conta de colaborador ----------
document.getElementById('btnCriarConta').addEventListener('click', async () => {
  const email = document.getElementById('loginEmail').value.trim();
  const senha = document.getElementById('loginSenha').value;
  if (!email || !senha) {
    mostrarMsgAdmin('loginMsg', 'Informe e-mail e senha.', 'err');
    return;
  }
  if (senha.length < 6) {
    mostrarMsgAdmin('loginMsg', 'A senha precisa ter pelo menos 6 caracteres.', 'err');
    return;
  }

  const dadosAdmin = await verificarAdmin(email);
  if (!dadosAdmin) {
    mostrarMsgAdmin('loginMsg', 'Esse e-mail ainda não foi convidado pelo administrador. Peça o convite antes de criar a conta.', 'err');
    return;
  }

  try {
    await auth.createUserWithEmailAndPassword(email, senha);
  } catch (err) {
    mostrarMsgAdmin('loginMsg', 'Não foi possível criar a conta: ' + err.message, 'err');
  }
});

document.getElementById('btnLogout').addEventListener('click', async () => {
  await auth.signOut();
  location.hash = '';
});

// ---------- permissões por papel (master x colaborador) ----------
function souMaster() {
  return window.MEU_PAPEL === 'master';
}

function aplicarPermissoesUI() {
  const master = souMaster();

  document.getElementById('papelBadge').textContent =
    'Logado como ' + (master ? 'administrador master' : 'colaborador') + ' (' + (auth.currentUser ? auth.currentUser.email : '') + ')';

  ['cardToggleInscricoes', 'cardRegras', 'cardDocumentos', 'cardColaboradores'].forEach(id => {
    document.getElementById(id).style.display = master ? 'block' : 'none';
  });

  document.getElementById('btnSorteioPrincipal').style.display = master ? 'inline-block' : 'none';
  document.getElementById('btnSorteioComplementar').style.display = master ? 'inline-block' : 'none';
  document.getElementById('btnResetSorteio').style.display = master ? 'inline-block' : 'none';
}

// ---------- liga/desliga inscrições ----------
document.getElementById('toggleInscricoes').addEventListener('change', async (e) => {
  if (!souMaster()) return;
  await db.collection('config').doc('geral').set({ inscricoesAbertas: e.target.checked }, { merge: true });
});

// ---------- caixa de regras ----------
function preencherFormRegras() {
  document.getElementById('regraTotalVagas').value = window.REGRAS.totalVagas;
  document.getElementById('regraPriorizarNovos').checked = window.REGRAS.priorizarNovos !== false;
  document.getElementById('regraTravar').checked = window.REGRAS.travarAposComplementar !== false;
}

document.getElementById('btnSalvarRegras').addEventListener('click', async () => {
  if (!souMaster()) return;
  const totalVagas = Math.max(1, parseInt(document.getElementById('regraTotalVagas').value, 10) || 36);
  const priorizarNovos = document.getElementById('regraPriorizarNovos').checked;
  const travarAposComplementar = document.getElementById('regraTravar').checked;

  await db.collection('config').doc('regras').set(
    { totalVagas, priorizarNovos, travarAposComplementar },
    { merge: true }
  );
  mostrarMsgAdmin('regrasMsg', 'Regras salvas. Já valem para o próximo sorteio.', 'ok');
});

// ---------- pasta do Google Drive para documentos ----------
function extrairIdPastaDrive(valor) {
  const v = valor.trim();
  const match = v.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (match) return match[1];
  return v; // já deve ser só o ID
}

async function preencherPastaDrive() {
  const doc = await db.collection('config').doc('documentos').get();
  document.getElementById('pastaDriveId').value = doc.exists ? (doc.data().driveFolderId || '') : '';
}

document.getElementById('btnSalvarPastaDrive').addEventListener('click', async () => {
  if (!souMaster()) return;
  const bruto = document.getElementById('pastaDriveId').value;
  if (!bruto.trim()) {
    mostrarMsgAdmin('pastaDriveMsg', 'Cole o link ou o ID da pasta.', 'err');
    return;
  }
  const driveFolderId = extrairIdPastaDrive(bruto);
  await db.collection('config').doc('documentos').set({ driveFolderId }, { merge: true });
  document.getElementById('pastaDriveId').value = driveFolderId;
  mostrarMsgAdmin('pastaDriveMsg', 'Pasta salva. Novos documentos enviados pelos moradores vão para essa pasta.', 'ok');
});

// ---------- colaboradores ----------
async function carregarColaboradores() {
  const snap = await db.collection('admins').orderBy('convidadoEm', 'desc').get().catch(() => null);
  const tbody = document.querySelector('#tabelaColaboradores tbody');
  tbody.innerHTML = '';
  if (!snap) return;
  snap.docs.forEach(d => {
    const data = d.data();
    const dataTexto = data.convidadoEm && data.convidadoEm.toDate ? data.convidadoEm.toDate().toLocaleDateString('pt-BR') : '—';
    const papelTexto = data.papel === 'master' ? 'Master' : 'Colaborador';
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${d.id}</td><td>${papelTexto}</td><td>${dataTexto}</td>`;
    tbody.appendChild(tr);
  });
}

document.getElementById('btnConvidarColaborador').addEventListener('click', async () => {
  if (!souMaster()) return;
  const email = normalizarEmail(document.getElementById('emailColaborador').value);
  if (!email || !email.includes('@')) {
    mostrarMsgAdmin('colaboradorMsg', 'Informe um e-mail válido.', 'err');
    return;
  }

  await db.collection('admins').doc(email).set({
    papel: 'colaborador', // síndico/conselho — pode validar vagas e documentos, mas não muda configurações
    convidadoPor: auth.currentUser ? auth.currentUser.email : null,
    convidadoEm: firebase.firestore.FieldValue.serverTimestamp()
  });

  // notificação por e-mail (opcional, depende do EmailJS estar configurado)
  const cfg = window.EMAILJS_CONFIG;
  if (cfg && cfg.serviceId && cfg.serviceId !== 'COLE_AQUI' && cfg.templateId) {
    try {
      await emailjs.send(cfg.serviceId, cfg.templateId, {
        to_email: email,
        data_sorteio: new Date().toLocaleDateString('pt-BR'),
        resultado_texto: `Você foi convidado para ajudar a validar vagas e documentos do Sorteio de Vagas. Acesse o link do painel e crie sua conta com este e-mail (${email}) para começar.`
      });
    } catch (err) {
      console.warn('Convite salvo, mas o e-mail de notificação falhou:', err);
    }
  }

  document.getElementById('emailColaborador').value = '';
  await carregarColaboradores();
  mostrarMsgAdmin('colaboradorMsg', `${email} convidado como colaborador. Peça para essa pessoa acessar o link e criar a conta com esse e-mail.`, 'ok');
});

// ---------- carregar dados ----------
let inscritosCache = [];
let sorteioTravado = false;

function statusDocumentoTexto(p) {
  if (!p.documentoStatus || p.documentoStatus === 'nao_enviado') return '<span class="small-note">Não enviado</span>';
  if (p.documentoStatus === 'enviando' || p.documentoStatus === 'aguardando_drive') return '<span class="small-note">Processando…</span>';
  if (p.documentoStatus === 'no_drive' && p.driveLink) return `<a class="link-doc" href="${p.driveLink}" target="_blank" rel="noopener">Ver no Drive</a>`;
  if (p.documentoStatus === 'erro') return '<span class="small-note" style="color:var(--red);">Erro no envio</span>';
  return '<span class="small-note">—</span>';
}

function celulaValidacao(p) {
  const status = p.validacaoStatus || 'pendente';
  const badge = `<span class="badge ${status}">${status}</span>`;
  const botoes = `
    <div class="valid-actions">
      <button class="btn-mini aprovar" data-id="${p.id}" data-acao="aprovado">Aprovar</button>
      <button class="btn-mini rejeitar" data-id="${p.id}" data-acao="rejeitado">Rejeitar</button>
    </div>`;
  return badge + botoes;
}

async function validarInscrito(id, status) {
  await db.collection('inscritos').doc(id).update({
    validacaoStatus: status,
    validadoPor: auth.currentUser ? auth.currentUser.email : null,
    validadoEm: firebase.firestore.FieldValue.serverTimestamp()
  });
  await carregarInscritos();
}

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
    tr.innerHTML = `<td>${p.nome}</td><td>${p.apto}</td><td>${p.telefone || '—'}</td><td>${p.proprietario === 'sim' ? 'Sim' : 'Não'}</td><td>${situacao}</td><td>${statusDocumentoTexto(p)}</td><td>${celulaValidacao(p)}</td>`;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll('.btn-mini').forEach(btn => {
    btn.addEventListener('click', () => validarInscrito(btn.dataset.id, btn.dataset.acao));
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
  aplicarPermissoesUI();
  preencherFormRegras();
  if (souMaster()) {
    await preencherPastaDrive();
    await carregarColaboradores();
  }
  await carregarInscritos();
  await carregarResultado();
}
window.AdminPanel = {
  carregarTudo,
  onRegrasAtualizadas: () => { preencherFormRegras(); atualizarEstadoBotoes(); }
};

// ---------- rodar sorteio principal ----------
document.getElementById('btnSorteioPrincipal').addEventListener('click', async () => {
  if (!souMaster()) return;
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
  if (!souMaster()) return;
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
  if (!souMaster()) return;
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
