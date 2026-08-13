// ============================================================
// SORTEIO.JS — regras do sorteio (configuráveis)
//
// 1) Sorteio principal: por padrão, quem nunca teve vaga ("novo")
//    tem prioridade; se sobrar vaga, quem já teve vaga ("antigo")
//    disputa o restante. Isso pode ser desligado (opcoes.priorizarNovos
//    = false), caso em que todos concorrem juntos, sem prioridade.
// 2) Ninguém mantém a vaga anterior automaticamente — o número da
//    vaga anterior é só um dado histórico, não bloqueia nada.
// 3) Sem vaga disponível -> pessoa vai para a RESERVA.
// 4) Sorteio complementar: sorteia só quem está na reserva, para as
//    vagas que sobraram livres, respeitando a mesma prioridade.
//    NÃO mexe nas vagas já atribuídas no sorteio principal — elas
//    ficam como estão.
// 5) "Travar após complementar": depois que o complementar rodar
//    pelo menos uma vez, o resultado fica travado (rodar o sorteio
//    principal de novo exige zerar o resultado antes). Antes do
//    complementar, o sorteio principal pode ser refeito livremente.
// 6) Resultado final ordenado por número da vaga.
// ============================================================

function embaralhar(lista) {
  const arr = [...lista];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function vagasLivresEntre(ocupadas, totalVagas) {
  const ocupadasSet = new Set(ocupadas);
  const livres = [];
  for (let v = 1; v <= totalVagas; v++) {
    if (!ocupadasSet.has(v)) livres.push(v);
  }
  return livres;
}

function gerarSorteioPrincipal(inscritos, totalVagas, opcoes = {}) {
  const priorizarNovos = opcoes.priorizarNovos !== false; // padrão: true

  const vagasDisponiveis = vagasLivresEntre([], totalVagas);
  const resultado = [];
  const reserva = [];

  function atribuir(p, grupo) {
    if (vagasDisponiveis.length > 0) {
      const vaga = vagasDisponiveis.shift();
      resultado.push({ vaga, nome: p.nome, apto: p.apto, grupo, vagaAnterior: p.vagaAnterior || null });
    } else {
      reserva.push({ nome: p.nome, apto: p.apto, grupo, vagaAnterior: p.vagaAnterior || null });
    }
  }

  if (priorizarNovos) {
    // novos primeiro, depois antigos disputam o que sobrar
    const novos = embaralhar(inscritos.filter(p => !p.usouVagaAnterior));
    const antigos = embaralhar(inscritos.filter(p => p.usouVagaAnterior));
    novos.forEach(p => atribuir(p, 'novo'));
    antigos.forEach(p => atribuir(p, 'antigo'));
  } else {
    // todo mundo no mesmo sorteio, sem prioridade
    const todos = embaralhar(inscritos);
    todos.forEach(p => atribuir(p, p.usouVagaAnterior ? 'antigo' : 'novo'));
  }

  resultado.sort((a, b) => a.vaga - b.vaga);
  return { resultado, reserva: embaralhar(reserva) };
}

function gerarSorteioComplementar(resultadoAtual, reservaAtual, totalVagas, opcoes = {}) {
  const priorizarNovos = opcoes.priorizarNovos !== false;

  const ocupadas = resultadoAtual.map(r => r.vaga);
  const vagasDisponiveis = vagasLivresEntre(ocupadas, totalVagas);

  const novoResultado = [...resultadoAtual];
  const novaReserva = [];

  function atribuir(p) {
    if (vagasDisponiveis.length > 0) {
      const vaga = vagasDisponiveis.shift();
      novoResultado.push({ vaga, nome: p.nome, apto: p.apto, grupo: p.grupo, vagaAnterior: p.vagaAnterior || null });
    } else {
      novaReserva.push(p);
    }
  }

  if (priorizarNovos) {
    const novosReserva = embaralhar(reservaAtual.filter(p => p.grupo !== 'antigo'));
    const antigosReserva = embaralhar(reservaAtual.filter(p => p.grupo === 'antigo'));
    novosReserva.forEach(atribuir);
    antigosReserva.forEach(atribuir);
  } else {
    embaralhar(reservaAtual).forEach(atribuir);
  }

  novoResultado.sort((a, b) => a.vaga - b.vaga);
  return { resultado: novoResultado, reserva: embaralhar(novaReserva) };
}

window.Sorteio = { gerarSorteioPrincipal, gerarSorteioComplementar, embaralhar, vagasLivresEntre };
