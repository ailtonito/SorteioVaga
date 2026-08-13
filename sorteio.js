// ============================================================
// SORTEIO.JS — regras extraídas da planilha original
//
// 1) Quem já usou vaga (usouVagaAnterior=true) mantém a vaga
//    anterior fixa. Não concorre no sorteio.
// 2) A vaga fixa é bloqueada: nunca é sorteada para outra pessoa.
// 3) Quem nunca usou vaga concorre às vagas livres (1..totalVagas).
// 4) Sem vaga livre disponível -> vai para a RESERVA.
// 5) Sorteio complementar: só entra quem está na reserva, e só
//    concorre às vagas que ainda sobraram livres.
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

function gerarSorteioPrincipal(inscritos, totalVagas) {
  const fixos = inscritos.filter(p => p.usouVagaAnterior && p.vagaAnterior);
  const novos = embaralhar(inscritos.filter(p => !p.usouVagaAnterior));

  const vagasFixas = fixos.map(p => p.vagaAnterior);
  const vagasLivres = vagasLivresEntre(vagasFixas, totalVagas);

  const resultado = fixos.map(p => ({
    vaga: p.vagaAnterior, nome: p.nome, apto: p.apto, tipo: 'fixed'
  }));

  const reserva = [];
  for (const p of novos) {
    if (vagasLivres.length > 0) {
      const vaga = vagasLivres.shift();
      resultado.push({ vaga, nome: p.nome, apto: p.apto, tipo: 'sorted' });
    } else {
      reserva.push({ nome: p.nome, apto: p.apto });
    }
  }

  resultado.sort((a, b) => a.vaga - b.vaga);
  return { resultado, reserva: embaralhar(reserva) };
}

function gerarSorteioComplementar(resultadoAtual, reservaAtual, totalVagas) {
  const ocupadas = resultadoAtual.map(r => r.vaga);
  const vagasLivres = vagasLivresEntre(ocupadas, totalVagas);
  const filaReserva = embaralhar(reservaAtual);

  const novoResultado = [...resultadoAtual];
  const novaReserva = [];

  for (const p of filaReserva) {
    if (vagasLivres.length > 0) {
      const vaga = vagasLivres.shift();
      novoResultado.push({ vaga, nome: p.nome, apto: p.apto, tipo: 'sorted' });
    } else {
      novaReserva.push({ nome: p.nome, apto: p.apto });
    }
  }

  novoResultado.sort((a, b) => a.vaga - b.vaga);
  return { resultado: novoResultado, reserva: novaReserva };
}

window.Sorteio = { gerarSorteioPrincipal, gerarSorteioComplementar, embaralhar, vagasLivresEntre };
