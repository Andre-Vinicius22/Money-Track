// MoneyTrack MVP - Controle Financeiro Pessoal
// - Cadastro de receitas/despesas
// - Listagem + exclusão
// - Totais e saldo
// - Persistência via localStorage

const STORAGE_KEY = "moneytrack_transacoes_v1";

const form = document.getElementById("formTransacao");
const inputDescricao = document.getElementById("descricao");
const inputValor = document.getElementById("valor");
const inputData = document.getElementById("data");
const msg = document.getElementById("msg");

const totalReceitasEl = document.getElementById("totalReceitas");
const totalDespesasEl = document.getElementById("totalDespesas");
const saldoAtualEl = document.getElementById("saldoAtual");

const listaEl = document.getElementById("listaTransacoes");
const estadoVazioEl = document.getElementById("estadoVazio");

const btnLimpar = document.getElementById("btnLimpar");
const btnLimparTudo = document.getElementById("btnLimparTudo");
const filtroTipo = document.getElementById("filtroTipo");

let transacoes = loadTransacoes();

// Setar data padrão (hoje) se estiver vazio
(function setDefaultDate() {
  if (!inputData.value) {
    const today = new Date();
    inputData.value = toISODate(today);
  }
})();

render();

// Eventos
form.addEventListener("submit", (e) => {
  e.preventDefault();
  clearMsg();

  const tipo = new FormData(form).get("tipo"); // "receita" | "despesa"
  const descricao = (inputDescricao.value || "").trim();
  const valor = Number(inputValor.value);
  const data = inputData.value;

  const errors = validate({ tipo, descricao, valor, data });
  if (errors.length) {
    setMsg(errors[0], "err");
    return;
  }

  const tx = {
    id: cryptoRandomId(),
    tipo,
    descricao,
    valor: round2(valor),
    data
  };

  transacoes.unshift(tx);
  saveTransacoes(transacoes);

  form.reset();
  // manter tipo receita selecionado e data como hoje
  form.querySelector('input[name="tipo"][value="receita"]').checked = true;
  inputData.value = toISODate(new Date());

  setMsg("Movimentação adicionada com sucesso.", "ok");
  render();
});

btnLimpar.addEventListener("click", () => {
  form.reset();
  form.querySelector('input[name="tipo"][value="receita"]').checked = true;
  inputData.value = toISODate(new Date());
  clearMsg();
  inputDescricao.focus();
});

btnLimparTudo.addEventListener("click", () => {
  clearMsg();
  if (transacoes.length === 0) {
    setMsg("Não há movimentações para limpar.", "warn");
    return;
  }

  const ok = confirm("Tem certeza que deseja apagar todas as movimentações?");
  if (!ok) return;

  transacoes = [];
  saveTransacoes(transacoes);
  setMsg("Todas as movimentações foram removidas.", "ok");
  render();
});

filtroTipo.addEventListener("change", () => render());

// ---------- Render ----------
function render() {
  const filtro = filtroTipo.value; // todos | receita | despesa
  const visiveis = filtro === "todos"
    ? transacoes
    : transacoes.filter(t => t.tipo === filtro);

  renderTabela(visiveis);
  renderResumo(transacoes); // resumo sempre do total geral
  renderEstadoVazio(visiveis);
}

function renderTabela(items) {
  listaEl.innerHTML = "";

  for (const tx of items) {
    const tr = document.createElement("tr");

    const tdTipo = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = `badge ${tx.tipo}`;
    badge.textContent = tx.tipo === "receita" ? "Receita" : "Despesa";
    tdTipo.appendChild(badge);

    const tdDesc = document.createElement("td");
    tdDesc.textContent = tx.descricao;

    const tdData = document.createElement("td");
    tdData.textContent = formatDateBR(tx.data);

    const tdValor = document.createElement("td");
    tdValor.className = "right";
    tdValor.textContent = formatBRL(tx.valor);

    const tdAcoes = document.createElement("td");
    tdAcoes.className = "right";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "action-link";
    btn.textContent = "Excluir";
    btn.addEventListener("click", () => remover(tx.id));
    tdAcoes.appendChild(btn);

    tr.appendChild(tdTipo);
    tr.appendChild(tdDesc);
    tr.appendChild(tdData);
    tr.appendChild(tdValor);
    tr.appendChild(tdAcoes);

    listaEl.appendChild(tr);
  }
}

function renderResumo(all) {
  const totalReceitas = all
    .filter(t => t.tipo === "receita")
    .reduce((acc, t) => acc + t.valor, 0);

  const totalDespesas = all
    .filter(t => t.tipo === "despesa")
    .reduce((acc, t) => acc + t.valor, 0);

  const saldo = totalReceitas - totalDespesas;

  totalReceitasEl.textContent = formatBRL(totalReceitas);
  totalDespesasEl.textContent = formatBRL(totalDespesas);
  saldoAtualEl.textContent = formatBRL(saldo);

  saldoAtualEl.classList.remove("positivo", "negativo");
  if (saldo > 0) saldoAtualEl.classList.add("positivo");
  if (saldo < 0) saldoAtualEl.classList.add("negativo");
}

function renderEstadoVazio(visiveis) {
  estadoVazioEl.style.display = visiveis.length === 0 ? "block" : "none";
}

// ---------- Ações ----------
function remover(id) {
  clearMsg();
  const tx = transacoes.find(t => t.id === id);
  if (!tx) return;

  const ok = confirm(`Excluir "${tx.descricao}" (${formatBRL(tx.valor)})?`);
  if (!ok) return;

  transacoes = transacoes.filter(t => t.id !== id);
  saveTransacoes(transacoes);
  setMsg("Movimentação removida.", "ok");
  render();
}

// ---------- Validação ----------
function validate({ tipo, descricao, valor, data }) {
  const errors = [];

  if (tipo !== "receita" && tipo !== "despesa") {
    errors.push("Selecione o tipo (Receita ou Despesa).");
  }
  if (!descricao) {
    errors.push("A descrição é obrigatória.");
  }
  if (!Number.isFinite(valor) || valor <= 0) {
    errors.push("Informe um valor maior que zero.");
  }
  if (!data) {
    errors.push("Informe a data.");
  }
  return errors;
}

// ---------- Storage ----------
function loadTransacoes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Garantir tipos
    return parsed
      .filter(x => x && typeof x === "object")
      .map(x => ({
        id: String(x.id || cryptoRandomId()),
        tipo: x.tipo === "despesa" ? "despesa" : "receita",
        descricao: String(x.descricao || ""),
        valor: round2(Number(x.valor || 0)),
        data: String(x.data || toISODate(new Date()))
      }))
      .filter(x => x.descricao && x.valor > 0);
  } catch {
    return [];
  }
}

function saveTransacoes(arr) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(arr));
}

// ---------- Util ----------
function setMsg(text, kind = "ok") {
  msg.textContent = text;
  msg.className = `msg ${kind}`;
}

function clearMsg() {
  msg.textContent = "";
  msg.className = "msg";
}

function formatBRL(value) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

function formatDateBR(isoDate) {
  // isoDate: YYYY-MM-DD
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function cryptoRandomId() {
  // fallback simples caso crypto não exista
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `id_${Math.random().toString(16).slice(2)}_${Date.now()}`;
}