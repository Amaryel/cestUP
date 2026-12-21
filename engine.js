/* FeiraUP - núcleo de cálculo (funções puras, sem DOM) */
(function (root) {
  'use strict';

  var TZ = 'America/Sao_Paulo';
  var EPS = 1e-9;

  /* ---------- utilidades ---------- */
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function round2(n) { n = num(n); return Math.round(n * 100 + (n >= 0 ? 1e-9 : -1e-9)) / 100; }
  function r6(n) { return Math.round(num(n) * 1e6) / 1e6; }
  function r3(n) { return Math.round(num(n) * 1e3) / 1e3; }
  function floorCov(x) { return Math.floor(x + EPS); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  function today() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
  function parseISO(iso) { var p = String(iso).split('-').map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); }
  function addDays(iso, n) {
    var p = String(iso).split('-').map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10);
  }
  /* primeira data, a partir de iso (inclusive), que cai no dia preferido do mês (dia 31 vira o último dia dos meses curtos) */
  function nextPayDay(iso, day) {
    day = Math.round(Number(day));
    if (!(day >= 1 && day <= 31) || !/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return iso;
    var p = String(iso).split('-').map(Number), y = p[0], m = p[1] - 1;
    for (var i = 0; i < 2; i++) {
      var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), d = new Date(Date.UTC(y, m, Math.min(day, last))).toISOString().slice(0, 10);
      if (d >= iso) return d; m++;
    }
    return iso;
  }
  function daysBetween(a, b) { return Math.round((parseISO(b) - parseISO(a)) / 864e5); }
  function validISO(iso) { return /^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')); }

  var moneyFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  var numFmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
  function money(n) { return moneyFmt.format(round2(n)); }
  function fnum(n) { return numFmt.format(r3(n)); }
  function fdate(iso) { if (!validISO(iso)) return '';var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function monthKey(iso) { return String(iso).slice(0, 7); }
  function fmonth(key) {
    var p = key.split('-');
    var nomes = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    return nomes[Number(p[1]) - 1] + '/' + p[0];
  }

  /* aceita "1.234,56", "12,5" e "12.5" */
  function parseNum(str) {
    if (typeof str === 'number') return isFinite(str) ? str : NaN;
    var s = String(str == null ? '' : str).trim().replace(/\s/g, '').replace(/^R\$/, '');
    if (s === '') return NaN;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  /* ---------- padrões ---------- */
  var DEFAULT_SETTINGS = { price: 340, term: '30-60', target: 10, minCover: 4, costMode: 'last', riceKg: 12, notifyDays: 2, notifyOverdue: false, pixKey: '', chargeMsg: '' };
  var DEFAULT_CHARGE_MSG = 'Olá, {nome}! Lembrando que o vencimento da parcela referente à feira do dia {feira} {situacao} dia {vencimento}. Para pagar, chave Pix: {pix}';
  var TERMS = ['30-60', 'avista', '30', 'fiado'];
  var CATS = ['Alimentos', 'Limpeza e higiene', 'Embalagens'];
  var EXPENSE_CATS = ['Combustível', 'Embalagens e sacolas', 'Caixotes e caixas', 'Frete e transporte', 'Alimentação', 'Manutenção', 'Taxas e tarifas', 'Itens extras', 'Outros'];

  function defaultProducts() {
    var A = CATS[0], L = CATS[1];
    function p(id, name, cat, unit, perBasket, packSize, packLabel, group) {
      var o = { id: id, name: name, cat: cat, unit: unit, perBasket: perBasket, packSize: packSize || 1, packLabel: packLabel || '' };
      if (group) o.group = group;
      return o;
    }
    return [
      p('p_arroz_pb', 'Arroz parboilizado (PB)', A, 'kg', 6, 30, 'fardo de 30', 'arroz'),
      p('p_arroz_br', 'Arroz branco', A, 'kg', 6, 30, 'fardo de 30', 'arroz'),
      p('p_acucar', 'Açúcar', A, 'kg', 3),
      p('p_flocao', 'Flocão de milho 500 g', A, 'un', 3),
      p('p_feijao', 'Feijão', A, 'kg', 1),
      p('p_tapioca', 'Goma de tapioca', A, 'kg', 1),
      p('p_cracker', 'Biscoito cream cracker', A, 'un', 1),
      p('p_maria', 'Biscoito Maria', A, 'un', 1),
      p('p_leite', 'Leite em pó Purelac 200 g', A, 'un', 2),
      p('p_cafe', 'Café moído 250 g', A, 'un', 2),
      p('p_macarrao', 'Macarrão espaguete 400 g', A, 'un', 2),
      p('p_sal', 'Sal refinado 1 kg', A, 'un', 1, 30, 'fardo de 30'),
      p('p_pimenta', 'Condimento pimenta', A, 'un', 1, 10, 'fardo de 10'),
      p('p_corante', 'Corante (colorau)', A, 'un', 1, 10, 'fardo de 10'),
      p('p_oleo', 'Óleo de soja 900 ml', A, 'un', 2),
      p('p_goiaba', 'Doce de goiaba 250 g', A, 'un', 1),
      p('p_margarina', 'Margarina 500 g', A, 'un', 1, 12, 'caixa de 12'),
      p('p_esponja', 'Esponja de lavar louça', L, 'un', 2, 80, 'caixa de 80'),
      p('p_sabao_po', 'Sabão em pó sachê 400 g', L, 'un', 1, 30, 'fardo de 30'),
      p('p_sabao_barra', 'Sabão em barra 450 g', L, 'un', 0.5),
      p('p_sabonete', 'Sabonete Ypê 85 g', L, 'un', 2, 12, 'dúzia de 12'),
      p('p_pasta', 'Pasta de dente 90 g', L, 'un', 1),
      p('p_detergente', 'Detergente Ypê 500 ml', L, 'un', 1),
      p('p_papel', 'Papel higiênico (pacote com 4)', L, 'un', 1),
      p('p_agua_san', 'Água sanitária', L, 'un', 1)
    ];
  }

  function newState() {
    return {
      settings: Object.assign({}, DEFAULT_SETTINGS),
      customers: [], suppliers: [], products: defaultProducts(),
      purchases: [], sales: [], adjustments: [], counts: [], quotes: [], payables: [], withdrawals: [], contributions: [], cashFixes: [], transfers: [], expenses: [], lists: []
    };
  }

  function byId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* ---------- migração de dados antigos ---------- */
  function normSettings(s) {
    var o = Object.assign({}, DEFAULT_SETTINGS, s || {});
    ['price', 'target', 'minCover', 'riceKg'].forEach(function (k) {
      var n = Number(o[k]);
      o[k] = isFinite(n) && n >= 0 ? n : DEFAULT_SETTINGS[k];
    });
    if (TERMS.indexOf(o.term) < 0) o.term = DEFAULT_SETTINGS.term;
    if (o.costMode !== 'avg' && o.costMode !== 'last') o.costMode = 'last';
    var nd = Math.round(Number(o.notifyDays)); o.notifyDays = isFinite(nd) && nd >= 0 && nd <= 30 ? nd : DEFAULT_SETTINGS.notifyDays;
    o.notifyOverdue = o.notifyOverdue === true;
    o.pixKey = String(o.pixKey || '').trim().slice(0, 120); o.chargeMsg = String(o.chargeMsg || '').slice(0, 1000);
    var gq = {}; if (o.groupQty && typeof o.groupQty === 'object') Object.keys(GROUPS).forEach(function (k) { var n = Number(o.groupQty[k]); if (k !== 'arroz' && isFinite(n) && n > 0) gq[k] = n; });
    o.groupQty = gq;
    return o;
  }

  function normProduct(p) {
    var o = Object.assign({}, p);
    o.id = o.id || uid();
    o.name = String(o.name || 'Produto');
    o.cat = CATS.indexOf(o.cat) >= 0 ? o.cat : CATS[0];
    o.unit = o.unit === 'kg' ? 'kg' : 'un';
    o.perBasket = Math.max(0, num(o.perBasket));
    o.packSize = Math.max(1, num(o.packSize) || 1);
    o.packLabel = String(o.packLabel || '');
    o.optional = o.optional === true;
    o.deleted = o.deleted === true;
    o.inactive = o.inactive === true || o.deleted;
    if (!o.group && /arroz/i.test(o.name)) o.group = 'arroz';
    else if (!o.group && /^\s*caf[eé](\s|$)/i.test(o.name)) o.group = 'cafe';
    else if (!o.group && /^\s*macarr/i.test(o.name)) o.group = 'macarrao';
    else if (!o.group && /^\s*leite\s+em\s+p[oó]/i.test(o.name)) o.group = 'leite';
    else if (!o.group && /^\s*sab[aã]o\s+em\s+barra/i.test(o.name)) o.group = 'sabao';
    if (!o.group || !GROUPS[o.group]) delete o.group;
    return o;
  }

  function migrate(raw) {
    var st = raw && typeof raw === 'object' ? (raw.state && typeof raw.state === 'object' ? raw.state : raw) : {};
    var out = newState();
    out.settings = normSettings(st.settings);
    out.products = Array.isArray(st.products) && st.products.length ? st.products.map(normProduct) : defaultProducts();
    // o arroz parboilizado também é comprado em fardo de 30 kg (igual ao arroz branco)
    out.products.forEach(function (p) { if (p.id === 'p_arroz_pb' && !(p.packSize > 1) && !p.packLabel) { p.packSize = 30; p.packLabel = 'fardo de 30'; } });

    out.suppliers = (Array.isArray(st.suppliers) ? st.suppliers : []).map(function (s) {
      return { id: s.id || uid(), name: String(s.name || 'Fornecedor'), address: String(s.address || ''), phone: String(s.phone || ''), doc: String(s.doc || '') };
    });

    out.customers = (Array.isArray(st.customers) ? st.customers : []).map(function (c) {
      var mods = {};
      if (c.mods && typeof c.mods === 'object') Object.keys(c.mods).forEach(function (k) { mods[k] = Math.max(0, num(c.mods[k])); });
      var brands = {};
      if (c.brands && typeof c.brands === 'object') Object.keys(c.brands).forEach(function (k) { var t = String(c.brands[k] || '').trim().slice(0, 60); if (t) brands[k] = t; });
      return { id: c.id || uid(), name: String(c.name || 'Cliente'), phone: String(c.phone || ''), address: String(c.address || ''), note: String(c.note || ''), mods: mods, brands: brands, payDay: (function (n) { n = Math.round(Number(n)); return n >= 1 && n <= 31 ? n : 0; })(c.payDay) };
    });

    out.purchases = (Array.isArray(st.purchases) ? st.purchases : []).map(function (pu) {
      var o = {
        id: pu.id || uid(), date: validISO(pu.date) ? pu.date : today(), supplierId: pu.supplierId || '', note: String(pu.note || ''),
        items: (Array.isArray(pu.items) ? pu.items : []).map(function (it) { return { pid: it.pid, qty: num(it.qty), total: round2(it.total) }; })
      };
      if (pu.paidFrom === 'pessoal') o.paidFrom = 'pessoal';
      if (METHODS[pu.method]) o.method = pu.method;
      if (pu.payableId) o.payableId = String(pu.payableId);
      return o;
    });
    out.purchases.forEach(function (pu) { if (pu.payableId && !(Array.isArray(st.payables) && st.payables.some(function (b) { return b.id === pu.payableId; }))) delete pu.payableId; });

    // contas a pagar (fornecedores a prazo e outras despesas) e retiradas para a conta pessoal
    out.payables = (Array.isArray(st.payables) ? st.payables : []).filter(function (b) { return b && num(b.amount) > 0; }).map(function (b) {
      var o = { id: b.id || uid(), desc: String(b.desc || 'Conta a pagar').slice(0, 120), supplierId: b.supplierId || '', amount: round2(b.amount), due: validISO(b.due) ? b.due : today(), note: String(b.note || '') };
      if (b.purchaseId) o.purchaseId = String(b.purchaseId);
      o.pays = (Array.isArray(b.pays) ? b.pays : []).filter(function (x) { return x && validISO(x.date) && num(x.amount) > 0; }).map(function (x) {
        var y = { date: x.date, amount: round2(x.amount), from: x.from === 'pessoal' ? 'pessoal' : 'caixa' }; if (METHODS[x.method]) y.method = x.method; return y;
      });
      return o;
    });
    // despesas do negócio (combustível, itens extras...)
    out.expenses = (Array.isArray(st.expenses) ? st.expenses : []).filter(function (x) { return x && num(x.amount) > 0; }).map(function (x) {
      var o = { id: x.id || uid(), date: validISO(x.date) ? x.date : today(), amount: round2(x.amount), cat: EXPENSE_CATS.indexOf(x.cat) >= 0 ? x.cat : 'Outros', desc: String(x.desc || '').slice(0, 120), from: x.from === 'pessoal' ? 'pessoal' : 'caixa' };
      if (METHODS[x.method]) o.method = x.method; return o;
    });
    // listas de compra salvas (planejar reposição)
    out.lists = (Array.isArray(st.lists) ? st.lists : []).filter(function (l) { return l && Array.isArray(l.items); }).map(function (l) {
      return { id: l.id || uid(), date: validISO(l.date) ? l.date : today(), title: String(l.title || 'Lista de compras').slice(0, 120), kind: String(l.kind || '').slice(0, 12), total: round2(l.total),
        items: l.items.filter(function (i) { return i && i.name; }).map(function (i) {
          var o = { pid: i.pid || '', name: String(i.name).slice(0, 80), unit: String(i.unit || '').slice(0, 12), qty: num(i.qty), packs: i.packs ? num(i.packs) : 0, packLabel: String(i.packLabel || '').slice(0, 40), supplierId: i.supplierId || '', supplierName: String(i.supplierName || '').slice(0, 80), done: i.done === true };
          if (i.unitCost != null && isFinite(num(i.unitCost))) { o.unitCost = round2(i.unitCost); o.cost = round2(i.cost); } return o;
        }) };
    });
    // dinheiro que o dono colocou no negócio
    /* depósitos: dinheiro físico que virou saldo Pix (não muda o total do caixa) */
    out.transfers = (Array.isArray(st.transfers) ? st.transfers : []).filter(function (x) { return x && num(x.amount) > 0; }).map(function (x) {
      return { id: x.id || uid(), date: validISO(x.date) ? x.date : today(), amount: round2(x.amount), note: String(x.note || '').slice(0, 120) };
    });
    /* acertos do caixa: diferença entre o saldo do sistema e o que existe de verdade (fica registrada) */
    out.cashFixes = (Array.isArray(st.cashFixes) ? st.cashFixes : []).filter(function (x) { return x && (x.method === 'pix' || x.method === 'dinheiro' || x.method === 'outro') && Math.abs(num(x.delta)) >= 0.005; }).map(function (x) {
      return { id: x.id || uid(), date: validISO(x.date) ? x.date : today(), method: x.method, delta: round2(x.delta), before: round2(x.before), informed: round2(x.informed), note: String(x.note || '').slice(0, 120) };
    });
    out.contributions = (Array.isArray(st.contributions) ? st.contributions : []).filter(function (w) { return w && num(w.amount) > 0; }).map(function (w) {
      var o = { id: w.id || uid(), date: validISO(w.date) ? w.date : today(), amount: round2(w.amount), note: String(w.note || '').slice(0, 120) };
      if (METHODS[w.method]) o.method = w.method; return o;
    });
    out.withdrawals = (Array.isArray(st.withdrawals) ? st.withdrawals : []).filter(function (w) { return w && num(w.amount) > 0; }).map(function (w) {
      var o = { id: w.id || uid(), date: validISO(w.date) ? w.date : today(), amount: round2(w.amount), note: String(w.note || '').slice(0, 120) };
      if (METHODS[w.method]) o.method = w.method; return o;
    });

    out.adjustments = (Array.isArray(st.adjustments) ? st.adjustments : []).map(function (a) {
      return { id: a.id || uid(), pid: a.pid, delta: r6(a.delta), date: validISO(a.date) ? a.date : today(), note: String(a.note || '') };
    });

    // contagens de estoque (conferência): o que foi contado vira o ponto de partida; o que existia antes não mexe mais no estoque
    out.counts = (Array.isArray(st.counts) ? st.counts : []).filter(function (c) { return c && c.qty && typeof c.qty === 'object' && c.ids; }).map(function (c) {
      var q = {}; Object.keys(c.qty).forEach(function (k) { var n = Number(c.qty[k]); if (isFinite(n) && n >= 0) q[k] = r6(n); });
      var ids = function (a) { return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : []; };
      return { id: c.id || uid(), at: validISO(c.at) ? c.at : today(), qty: q, ids: { s: ids(c.ids.s), p: ids(c.ids.p), a: ids(c.ids.a) } };
    });

    // cotações feitas andando de comércio em comércio (não mexem no estoque)
    out.quotes = (Array.isArray(st.quotes) ? st.quotes : []).filter(function (q) {
      return q && typeof q.pid === 'string' && String(q.place || '').trim() && num(q.price) > 0 && num(q.qty) > 0;
    }).map(function (q) {
      return { id: q.id || uid(), pid: q.pid, place: String(q.place).trim().slice(0, 60), price: round2(q.price), qty: r3(q.qty), date: validISO(q.date) ? q.date : today() };
    });

    var defItems = {};
    out.products.forEach(function (p) { if (p.perBasket > 0) defItems[p.id] = p.perBasket; });

    out.sales = (Array.isArray(st.sales) ? st.sales : []).map(function (s) {
      var sale = Object.assign({}, s);
      sale.id = sale.id || uid();
      sale.date = validISO(sale.date) ? sale.date : today();
      sale.qty = num(sale.qty) > 0 ? num(sale.qty) : 1;
      sale.price = sale.price != null && isFinite(Number(sale.price)) ? num(sale.price) : out.settings.price;
      if (!sale.items || typeof sale.items !== 'object' || Array.isArray(sale.items) || !Object.keys(sale.items).length) sale.items = Object.assign({}, defItems);
      else { var it = {}; Object.keys(sale.items).forEach(function (k) { it[k] = Math.max(0, num(sale.items[k])); }); sale.items = it; }
      sale.mods = Array.isArray(sale.mods) ? sale.mods : [];
      sale.parcels = (Array.isArray(sale.parcels) ? sale.parcels : []).map(function (p) {
        var q = { id: p.id || uid(), due: validISO(p.due) ? p.due : sale.date, amount: round2(p.amount), paid: !!p.paid, received: round2(p.received) };
        if (p.kind === 'entrada' || p.kind === 'avista') q.kind = p.kind;
        if (Array.isArray(p.pays)) q.pays = p.pays.filter(function (x) { return x && validISO(x.date) && num(x.amount) > 0; }).map(function (x) { var y = { date: x.date, amount: round2(x.amount) }; if (METHODS[x.method]) y.method = x.method; return y; });
        return q;
      });
      if (!sale.customerId || !byId(out.customers, sale.customerId)) {
        var nm = String(sale.customerName || sale.customer || sale.cliente || sale.name || '').trim();
        var found = null;
        if (nm) {
          out.customers.forEach(function (c) { if (c.name.toLowerCase() === nm.toLowerCase()) found = c; });
          if (!found) { found = { id: uid(), name: nm, phone: '', address: '', note: '', mods: {} }; out.customers.push(found); }
        }
        sale.customerId = found ? found.id : '';
      }
      if (!isFinite(Number(sale.costSnap)) || sale.costSnap === '' || sale.costSnap == null) sale.costSnap = 0;
      sale._needCost = !(s.costSnap != null && isFinite(Number(s.costSnap)));
      return sale;
    });

    out.sales.forEach(function (s) {
      if (s._needCost) s.costSnap = round2(basketCost(out, s.items).cost);
      delete s._needCost;
    });
    out.v = 1;
    delete out.v;
    out.customers.forEach(function (c) { c.brands = c.brands || {}; c.payDay = c.payDay || 0; });
    // campos que esta versão não conhece (de uma versão mais nova do app) passam intactos, para nunca se perderem na sincronização
    Object.keys(st).forEach(function (k) { if (!(k in out) && k !== 'v') out[k] = st[k]; });
    return out;
  }

  /* ---------- estoque e cobertura ---------- */
  /* grupos de variação: produtos que se alternam na cesta (ex.: dois tipos de café). O total por cesta é fixo. */
  var GROUPS = { arroz: 'Arroz', cafe: 'Café', macarrao: 'Macarrão', leite: 'Leite em pó', sabao: 'Sabão em barra' };
  function groupMembers(state, key) { return state.products.filter(function (p) { return p.group === key && !p.inactive; }); }
  /* marcas que contam para a feira estar pronta: as opcionais ficam de fora (se todas forem opcionais, valem todas) */
  function groupReq(state, key) { var m = groupMembers(state, key), r = m.filter(function (p) { return !p.optional; }); return r.length ? r : m; }
  function groupKeys(state) { return Object.keys(GROUPS).filter(function (k) { return groupMembers(state, k).length; }); }
  function groupTotal(state, key) {
    if (key === 'arroz') return num(state.settings.riceKg);
    var set = state.settings && state.settings.groupQty && num(state.settings.groupQty[key]);
    if (set > 0) return set;
    // sem total definido nos Padrões: a maior quantidade padrão entre as marcas (as marcas se alternam, não se somam)
    return groupMembers(state, key).reduce(function (a, p) { return Math.max(a, num(p.perBasket)); }, 0);
  }
  /* grupos sem escolha de marca na venda: entra sempre o produto "econômico" (ou o principal) e o resto se lança à mão */
  var FIXED_GROUPS = { sabao: 1 };
  function fixedProduct(state, key) {
    if (!FIXED_GROUPS[key]) return null;
    var mem = groupMembers(state, key);
    return mem.filter(function (p) { return /econ[oô]mic/i.test(p.name); })[0] ||
      mem.slice().sort(function (a, b) { return num(b.perBasket) - num(a.perBasket); })[0] || null;
  }
  function groupUnit(state, key) { var m = groupMembers(state, key); return m.length ? m[0].unit : 'un'; }


  /* ---------- feira padrão (o que vai em cada cesta) ---------- */
  var STANDARD = [
    { group: 'arroz', qty: 12, label: 'Arroz (branco ou parboilizado)', name: 'Arroz' },
    { re: /^\s*a[cç][uú]car/i, qty: 3, label: 'Açúcar' }, { re: /floc[aã]o|massa\s+de\s+milho|novomilho/i, qty: 3, label: 'Massa de milho (Novomilho)', name: 'Massa de milho' },
    { group: 'macarrao', qty: 2, label: 'Macarrão' }, { group: 'cafe', qty: 2, label: 'Café' }, { group: 'leite', qty: 2, label: 'Leite em pó' },
    { re: /[oó]leo/i, qty: 2, label: 'Óleo de soja' }, { re: /feij[aã]o/i, qty: 1, label: 'Feijão' }, { re: /tapioca/i, qty: 1, label: 'Tapioca' },
    { re: /cream\s*cracker/i, qty: 1, label: 'Biscoito cream cracker' }, { re: /biscoito\s+maria/i, qty: 1, label: 'Biscoito Maria' }, { re: /goiaba/i, qty: 1, label: 'Doce de goiaba' },
    { re: /colorau|corante/i, qty: 1, label: 'Condimento colorau' }, { re: /pimenta/i, qty: 1, label: 'Condimento pimenta' }, { re: /^\s*sal(\s|$)/i, qty: 1, label: 'Sal' },
    { re: /manteiga|margarina/i, qty: 0, label: 'Manteiga (vai em sacola separada)', name: 'Manteiga' },
    { re: /papel\s+higi/i, qty: 1, label: 'Papel higiênico', clean: true }, { re: /[aá]gua\s+sanit/i, qty: 1, label: 'Água sanitária', clean: true },
    { group: 'sabao', qty: 1, label: 'Sabão em barra', clean: true }, { re: /detergente/i, qty: 1, label: 'Detergente', clean: true },
    { re: /pasta\s+de\s+dente|colgate/i, qty: 1, label: 'Pasta de dente', clean: true }, { re: /sab[aã]o\s+em\s+p[oó]/i, qty: 1, label: 'Sabão em pó', clean: true },
    { re: /sabonete/i, qty: 2, label: 'Sabonete', clean: true }, { re: /bucha|esponja/i, qty: 2, label: 'Bucha de lavar louça', clean: true }
  ];
  /* compara a feira padrão com o cadastro: o que já está certo, o que será ajustado e o que não foi encontrado */
  function planStandard(state) {
    var rows = [], used = {};
    STANDARD.forEach(function (it) {
      var r = { label: it.label, qty: it.qty, clean: !!it.clean, group: it.group || '', status: 'ok', from: null, pids: [] };
      if (it.group && groupMembers(state, it.group).length > 1) {
        var mem = groupMembers(state, it.group); r.pids = mem.map(function (p) { return p.id; }); mem.forEach(function (p) { used[p.id] = 1; });
        if (!mem.length) r.status = 'missing'; else { r.from = groupTotal(state, it.group); if (Math.abs(r.from - it.qty) > 1e-9) r.status = 'change'; }
      } else {
        var m = (state.products || []).filter(function (p) { return !used[p.id] && (it.group ? p.group === it.group && !p.inactive : (!p.group && it.re.test(p.name))); })[0];
        if (!m) r.status = it.qty > 0 ? 'missing' : 'ok'; else { used[m.id] = 1; r.pids = [m.id]; r.from = num(m.perBasket); r.unit = m.unit; if (Math.abs(r.from - it.qty) > 1e-9) r.status = 'change'; }
      }
      rows.push(r);
    });
    var extras = (state.products || []).filter(function (p) { return num(p.perBasket) > 0 && !used[p.id]; }).map(function (p) { return { pid: p.id, name: p.name, qty: num(p.perBasket) }; });
    return { rows: rows, extras: extras };
  }
  function applyStandard(state, plan) {
    var n = 0;
    plan.rows.forEach(function (r, i) {
      if (r.status !== 'change') return;
      var it = STANDARD[i];
      if (it.group && groupMembers(state, it.group).length > 1) { if (it.group === 'arroz') state.settings.riceKg = it.qty; else {
        state.settings.groupQty = Object.assign({}, state.settings.groupQty); state.settings.groupQty[it.group] = it.qty;
        var mem = groupMembers(state, it.group), top = mem.slice().sort(function (a, b) { return num(b.perBasket) - num(a.perBasket); })[0];
        if (top && !(num(top.perBasket) > 0)) top.perBasket = it.qty; } }
      else { var p = byId(state.products, r.pids[0]); if (p) p.perBasket = it.qty; }
      n++;
    });
    return n;
  }

  /* ---------- unificar marcas: um produto por item; a marca preferida vai na observação do cliente ---------- */
  /* itens da feira padrão que hoje existem em mais de um produto (marcas): arroz PB/branco, café, bucha... */
  function variantSets(state) {
    var used = {}, sets = [];
    STANDARD.forEach(function (it, i) {
      if (it.group === 'arroz') return; // arroz é sempre escolha obrigatória entre branco e parboilizado: nunca se unifica
      var list = (state.products || []).filter(function (p) {
        if (used[p.id] || p.inactive) return false;
        return it.group ? p.group === it.group : (!p.group && it.re.test(p.name));
      });
      list.forEach(function (p) { used[p.id] = 1; });
      if (list.length > 1) sets.push({ idx: i, label: it.label, name: it.name || (it.group ? GROUPS[it.group] : it.label), qty: it.qty, group: it.group || '', pids: list.map(function (p) { return p.id; }) });
    });
    return sets;
  }
  function pidUse(state, pid) {
    var n = 0;
    (state.purchases || []).forEach(function (pu) { (pu.items || []).forEach(function (it) { if (it.pid === pid) n++; }); });
    (state.sales || []).forEach(function (s) { if (s.items && num(s.items[pid]) > 0) n++; });
    return n;
  }
  function recomposePlan(state) {
    var sets = variantSets(state).map(function (s) {
      var prods = s.pids.map(function (id) { var p = byId(state.products, id); return { id: id, name: p.name, uses: pidUse(state, id) }; });
      return { idx: s.idx, name: s.name, qty: s.qty, group: s.group, pids: s.pids, products: prods };
    });
    var custs = 0;
    (state.customers || []).forEach(function (c) { if (prefsFor(state, c.id, sets).length) custs++; });
    return { sets: sets, customers: custs };
  }
  /* última compra do cliente que levou algum produto do conjunto -> nomes das marcas que ele levou */
  function lastSaleWith(state, cid, pids) {
    var best = null;
    (state.sales || []).forEach(function (s) {
      if (s.customerId !== cid || !s.items) return;
      if (!pids.some(function (id) { return num(s.items[id]) > 0; })) return;
      if (!best || s.date >= best.date) best = s;
    });
    return best;
  }
  function prefsFor(state, cid, sets) {
    var out = [];
    sets.forEach(function (st) {
      var ls = lastSaleWith(state, cid, st.pids); if (!ls) return;
      var names = st.pids.filter(function (id) { return num(ls.items[id]) > 0; }).map(function (id) { return byId(state.products, id).name; });
      if (names.length) out.push(names.join(' + '));
    });
    return out;
  }
  /* "Leite em pó Camponesa" -> "Camponesa": tira do nome da marca o nome do item único */
  function brandLabel(itemName, variantName) {
    var a = String(itemName).trim().toLowerCase(), v = String(variantName).trim();
    if (v.toLowerCase().indexOf(a) === 0 && v.length > a.length) v = v.slice(a.length).replace(/^[\s\-–:()]+|[\s\-–:]+$/g, '');
    return v || String(variantName).trim();
  }
  function setPrefNote(note, prefs) {
    var base = String(note || '').replace(/(^|\s*\|\s*)Prefere:.*$/, '').trim();
    return prefs.length ? (base ? base + ' | ' : '') + 'Prefere: ' + prefs.join(' · ') : base;
  }
  /* arrumação única: inativa Assolan e sacolas de 1/2 kg e unifica as marcas (item único + marca na observação) */
  var RETIRE_RE = [/assolan/i, /sacol\w*[^\d]{0,12}[12]\s*kg/i, /[12]\s*kg[^\d]{0,12}sacol/i];
  function tidyOnce(state) {
    state.settings = state.settings || {};
    if (state.settings.tidy1) return null;
    var res = { retired: 0, merged: 0, customers: 0 };
    (state.products || []).forEach(function (p) {
      if (p.inactive || !RETIRE_RE.some(function (r) { return r.test(p.name); })) return;
      p.inactive = true; p.perBasket = 0; res.retired++;
    });
    var r = applyRecompose(state); res.merged = r.merged; res.customers = r.customers;
    state.settings.tidy1 = true;
    return res;
  }
  /* aplica: anota as marcas nos clientes, soma estoque e histórico num produto só e ajusta a cesta à feira padrão */
  function applyRecompose(state) {
    var sets = recomposePlan(state).sets, res = { merged: 0, customers: 0, removed: 0 };
    if (!sets.length) return res;
    (state.customers || []).forEach(function (c) {
      var pr = prefsFor(state, c.id, sets); if (!pr.length) return;
      c.note = setPrefNote(c.note, pr); res.customers++;
      // marca por item: fica na venda do cliente como observação (ex.: Leite em pó (obs: Camponesa))
      c.brands = c.brands || {};
      sets.forEach(function (st) {
        var ls = lastSaleWith(state, c.id, st.pids); if (!ls) return;
        var tg = st.products.slice().sort(function (a, b) { return b.uses - a.uses; })[0].id;
        var nm = st.pids.filter(function (id) { return num(ls.items[id]) > 0; }).map(function (id) { return brandLabel(st.name, byId(state.products, id).name); });
        if (nm.length) c.brands[tg] = nm.join(' + ');
      });
    });
    sets.forEach(function (st) {
      var tgt = st.products.slice().sort(function (a, b) { return b.uses - a.uses; })[0].id, others = st.pids.filter(function (id) { return id !== tgt; });
      var map = {}; others.forEach(function (id) { map[id] = 1; });
      function fold(obj) { // { pid: qty } -> soma das marcas no produto único
        if (!obj) return; others.forEach(function (id) { if (obj[id] != null) { obj[tgt] = round2((num(obj[tgt]) || 0) + num(obj[id])); delete obj[id]; } });
      }
      (state.purchases || []).forEach(function (pu) { (pu.items || []).forEach(function (it) { if (map[it.pid]) it.pid = tgt; }); });
      (state.sales || []).forEach(function (s) { fold(s.items); });
      (state.customers || []).forEach(function (c) { fold(c.mods); });
      (state.adjustments || []).forEach(function (a) { if (map[a.pid]) a.pid = tgt; });
      (state.quotes || []).forEach(function (q) { if (map[q.pid]) q.pid = tgt; });
      (state.lists || []).forEach(function (l) { (l.items || []).forEach(function (it) { if (map[it.pid]) it.pid = tgt; }); });
      (state.counts || []).forEach(function (c) { fold(c.qty); });
      var p = byId(state.products, tgt); p.name = st.name; p.optional = false; p.inactive = false; p.deleted = false; p.perBasket = st.qty; delete p.group;
      state.products = state.products.filter(function (q) { return !map[q.id]; });
      if (st.group && state.settings.groupQty) delete state.settings.groupQty[st.group];
      res.merged++; res.removed += others.length;
    });
    applyStandard(state, planStandard(state));
    return res;
  }

  /* ---------- arroz: ou é branco, ou é parboilizado (nunca um item só) ---------- */
  function riceBroken(state) {
    return (state.products || []).filter(function (p) { return p.group === 'arroz' && !p.inactive; }).length < 2;
  }
  /* devolve a cada compra, venda, contagem e ajuste o tipo de arroz que ele tinha na cópia anterior; conta quantas linhas de compra mudaram */
  function riceTypes(st) { return (st && st.products || []).filter(function (p) { return p.group === 'arroz' || /arroz/i.test(p.name); }).map(function (p) { return p.id; }); }
  function restoreRiceHistory(state, old, rid) {
    var moved = 0;
      var oldBy = function (arr, id) { return (arr || []).filter(function (x) { return x.id === id; })[0]; };
      (state.sales || []).forEach(function (s2) { var o = oldBy(old.sales, s2.id); if (!o || !o.items) return; s2.items = s2.items || {}; rid.forEach(function (id) { if (o.items[id] != null) s2.items[id] = o.items[id]; else delete s2.items[id]; }); });
      (state.customers || []).forEach(function (c) { var o = oldBy(old.customers, c.id); if (c.brands) rid.forEach(function (id) { delete c.brands[id]; }); if (!o || !o.mods) return; c.mods = c.mods || {}; rid.forEach(function (id) { if (o.mods[id] != null) c.mods[id] = o.mods[id]; else delete c.mods[id]; }); });
      (state.counts || []).forEach(function (c) { var o = oldBy(old.counts, c.id); if (!o || !o.qty) return; rid.forEach(function (id) { if (o.qty[id] != null) c.qty[id] = o.qty[id]; else delete c.qty[id]; }); });
      (state.purchases || []).forEach(function (pu) { var o = oldBy(old.purchases, pu.id); if (!o || !o.items || o.items.length !== (pu.items || []).length) return; pu.items.forEach(function (it, i) { if (rid.indexOf(o.items[i].pid) >= 0) if (it.pid !== o.items[i].pid) { it.pid = o.items[i].pid; moved++; } }); });
      (state.adjustments || []).forEach(function (a) { var o = oldBy(old.adjustments, a.id); if (o && rid.indexOf(o.pid) >= 0) a.pid = o.pid; });
      (state.quotes || []).forEach(function (q) { var o = oldBy(old.quotes, q.id); if (o && rid.indexOf(o.pid) >= 0) q.pid = o.pid; });
    return moved;
  }
  /* arroz já está separado, mas alguma compra ficou no tipo errado: confere com uma cópia anterior à unificação */
  function rehomeRice(state, old) {
    var rid = riceTypes(old); if (rid.length < 2 || riceBroken(state)) return 0;
    return restoreRiceHistory(state, old, rid);
  }
  /* recria os dois tipos de arroz. Com a cópia anterior à unificação (old), devolve também o que cada compra, venda e contagem levou de cada tipo */
  function restoreRice(state, old) {
    if (!riceBroken(state)) return { done: false };
    var ids = ['p_arroz_pb', 'p_arroz_br'], oldRice = [];
    if (old && old.products) oldRice = old.products.filter(function (p) { return p.group === 'arroz' || /arroz/i.test(p.name); });
    var mode = oldRice.length > 1 ? 'backup' : 'basic';
    var defs = defaultProducts().filter(function (p) { return p.group === 'arroz'; });
    var want = mode === 'backup' ? oldRice : defs;
    var surv = (state.products || []).filter(function (p) { return p.group === 'arroz' || /^arroz\b/i.test(p.name); })[0];
    var survUsed = false;
    want.forEach(function (w) {
      var fresh = normProduct(Object.assign({}, w, { inactive: false, deleted: false, group: 'arroz' }));
      var cur = byId(state.products, w.id);
      if (!cur && !survUsed && mode === 'basic' && surv && ids.indexOf(surv.id) < 0) { cur = surv; fresh.id = surv.id; }
      if (cur) { Object.keys(fresh).forEach(function (k) { cur[k] = fresh[k]; }); if (surv && cur.id === surv.id) survUsed = true; }
      else state.products.push(fresh);
    });
    var rid = oldRice.map(function (p) { return p.id; });
    if (mode === 'backup') {
      restoreRiceHistory(state, old, rid);
    } else {
      (state.customers || []).forEach(function (c) { if (c.brands) ids.forEach(function (id) { delete c.brands[id]; }); });
    }
    state.settings.riceKg = state.settings.riceKg > 0 ? state.settings.riceKg : 12;
    return { done: true, mode: mode };
  }

  /* última contagem de cada produto: { pid: { qty, at, c } } */
  function baselines(state) {
    var out = {}; (state.counts || []).forEach(function (c) { Object.keys(c.qty).forEach(function (pid) { if (!out[pid] || c.at >= out[pid].at) out[pid] = { qty: c.qty[pid], at: c.at, c: c }; }); });
    return out;
  }
  /* a venda já existia quando o estoque foi contado: mexer nela não muda mais o estoque */
  function saleCounted(state, saleId) { return (state.counts || []).some(function (c) { return c.ids.s.indexOf(saleId) >= 0; }); }
  /* grava a contagem: counts = { pid: quantidade }. Daqui em diante o estoque desses produtos parte dela. */
  function saveCount(state, counts, hoje) {
    var q = {}; Object.keys(counts).forEach(function (pid) { if (byId(state.products, pid) && isFinite(counts[pid]) && counts[pid] >= 0) q[pid] = r6(counts[pid]); });
    if (!Object.keys(q).length) return null;
    var rec = { id: uid(), at: hoje || today(), qty: q, ids: { s: state.sales.map(function (x) { return x.id; }), p: state.purchases.map(function (x) { return x.id; }), a: state.adjustments.map(function (x) { return x.id; }) } };
    state.counts = (state.counts || []).concat([rec]);
    // descarta contagens antigas que já foram totalmente substituídas por outras mais novas
    var b = baselines(state); state.counts = state.counts.filter(function (c) { return Object.keys(c.qty).some(function (pid) { return b[pid] && b[pid].c === c; }); });
    return rec;
  }

  function derive(state) {
    var products = state.products || [];
    var bought = {}, sold = {}, adj = {}, stock = {}, seen = {};
    (state.purchases || []).forEach(function (pu) {
      (pu.items || []).forEach(function (it) { bought[it.pid] = (bought[it.pid] || 0) + num(it.qty); seen[it.pid] = true; });
    });
    (state.sales || []).forEach(function (s) {
      var q = num(s.qty), items = s.items || {};
      Object.keys(items).forEach(function (pid) { sold[pid] = (sold[pid] || 0) + q * num(items[pid]); if (num(items[pid]) > 0) seen[pid] = true; });
    });
    (state.adjustments || []).forEach(function (a) { adj[a.pid] = (adj[a.pid] || 0) + num(a.delta); seen[a.pid] = true; });
    var base = baselines(state);
    products.forEach(function (p) {
      bought[p.id] = r6(bought[p.id] || 0); sold[p.id] = r6(sold[p.id] || 0); adj[p.id] = r6(adj[p.id] || 0);
      stock[p.id] = r6(bought[p.id] - sold[p.id] + adj[p.id]);
      var b = base[p.id];
      if (b) {
        // a última contagem manda: conta só o que foi lançado depois dela
        var pb = 0, sd = 0, ad = 0, inP = b.c.ids.p, inS = b.c.ids.s, inA = b.c.ids.a;
        (state.purchases || []).forEach(function (pu) { if (inP.indexOf(pu.id) < 0) (pu.items || []).forEach(function (it) { if (it.pid === p.id) pb += num(it.qty); }); });
        (state.sales || []).forEach(function (sa) { if (inS.indexOf(sa.id) < 0 && sa.items) sd += num(sa.qty) * num(sa.items[p.id]); });
        (state.adjustments || []).forEach(function (a) { if (a.pid === p.id && inA.indexOf(a.id) < 0) ad += num(a.delta); });
        stock[p.id] = r6(b.qty + pb - sd + ad);
      }
    });
    var groups = [];
    products.forEach(function (p) {
      // produto recém-cadastrado, sem nenhuma compra, ajuste ou venda, ainda não conta na cobertura (cadastro não mexe no estoque)
      if (p.group || p.optional || p.inactive || !(num(p.perBasket) > 0) || !seen[p.id]) return;
      groups.push({ key: p.id, name: p.name, pids: [p.id], cov: floorCov(stock[p.id] / p.perBasket) });
    });
    groupKeys(state).slice().reverse().forEach(function (key) {
      var mem = groupReq(state, key), all = groupMembers(state, key), tot = groupTotal(state, key);
      if (!(tot > 0) || !all.some(function (p) { return seen[p.id]; })) return;
      // marca opcional nunca limita, mas o que ela tem em estoque ajuda a fechar cestas
      var sum = all.reduce(function (a, p) { return a + Math.max(0, stock[p.id]); }, 0);
      groups.unshift({ key: key, name: GROUPS[key], pids: mem.map(function (p) { return p.id; }), cov: floorCov(sum / tot) });
    });
    var covOf = {}, ownCov = {};
    groups.forEach(function (g) { g.pids.forEach(function (pid) { covOf[pid] = g.cov; ownCov[pid] = g.cov; }); });
    // dentro de um grupo (arroz, café...) cada marca mostra quanto cobre só com o próprio estoque
    groupKeys(state).forEach(function (key) {
      var tot = groupTotal(state, key); if (!(tot > 0)) return;
      groupMembers(state, key).forEach(function (p) { if (p.id in covOf) ownCov[p.id] = floorCov(stock[p.id] / tot); });
    });
    var total = groups.length ? Math.max(0, Math.min.apply(null, groups.map(function (g) { return g.cov; }))) : 0;
    var limiting = groups.filter(function (g) { return g.cov === Math.min.apply(null, groups.map(function (x) { return x.cov; })); });
    return { bought: bought, sold: sold, adj: adj, base: base, stock: stock, groups: groups, covOf: covOf, ownCov: ownCov, total: total, limiting: limiting };
  }

  function statusOf(cov, settings) {
    var m = num(settings.minCover);
    if (cov < m) return 'urgent';
    if (cov <= m + 2) return 'near';
    return 'ok';
  }

  /* ---------- custos ---------- */
  /* Histórico de preço de um produto: custo unitário da última compra de cada fornecedor (para cotação). */
  function priceHistory(state, pid) {
    var per = {};
    (state.purchases || []).forEach(function (pu, idx) {
      var q = 0, t = 0;
      (pu.items || []).forEach(function (it) { if (it.pid === pid && num(it.qty) > 0) { q += num(it.qty); t += num(it.total); } });
      if (q <= 0) return;
      var key = pu.supplierId || '', cur = per[key];
      if (!cur || pu.date > cur.date || (pu.date === cur.date && idx > cur.idx)) per[key] = { supplierId: key, date: pu.date, idx: idx, qty: q, total: round2(t), unit: t / q };
    });
    var rows = Object.keys(per).map(function (k) { return per[k]; });
    rows.sort(function (a, b) { return a.unit - b.unit; });
    var last = null;
    rows.forEach(function (r) { if (!last || r.date > last.date || (r.date === last.date && r.idx > last.idx)) last = r; });
    return { rows: rows, last: last, best: rows.length ? rows[0] : null };
  }

  function normText(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  /* Quadro de preços de um produto: última compra de cada fornecedor + última cotação de cada comércio, do menor para o maior. */
  function priceBoard(state, pid) {
    var hist = priceHistory(state, pid), rows = [], latest = {};
    hist.rows.forEach(function (r) {
      var sup = (state.suppliers || []).filter(function (x) { return x.id === r.supplierId; })[0];
      rows.push({ source: 'compra', place: sup ? sup.name : 'Compra sem fornecedor', unit: r.unit, date: r.date, qty: r.qty, total: r.total });
    });
    (state.quotes || []).forEach(function (q, i) {
      if (q.pid !== pid) return;
      var k = normText(q.place), cur = latest[k];
      if (!cur || q.date > cur.q.date || (q.date === cur.q.date && i > cur.i)) latest[k] = { q: q, i: i };
    });
    Object.keys(latest).forEach(function (k) {
      var q = latest[k].q;
      rows.push({ source: 'cotação', place: q.place, unit: q.price / q.qty, date: q.date, qty: q.qty, total: q.price, id: q.id });
    });
    rows.sort(function (a, b) { return a.unit - b.unit; });
    return { rows: rows, best: rows.length ? rows[0] : null, lastBuy: hist.last };
  }
  /* Onde comprar: para cada produto cotado, escolhe o menor preço (cotação ou compra anterior) e agrupa por comércio.
     want: { pid: quantidade }. Sem quantidade informada, usa a da última cotação. */
  function shoppingPlan(state, want) {
    want = want || {};
    var stores = {}, order = [], items = 0, compared = 0, total = 0, saves = 0, noQty = [];
    var cands = {}; // comércio -> { place, total, count, all }
    var prods = [];
    (state.products || []).forEach(function (p) {
      var quotes = (state.quotes || []).filter(function (q) { return q.pid === p.id; });
      if (!quotes.length) return;
      var bd = priceBoard(state, p.id); if (!bd.best) return;
      var qty = num(want[p.id]); var why = 'repor';
      if (!(qty > 0)) { qty = num(quotes[quotes.length - 1].qty); why = 'cotação'; }
      if (!(qty > 0)) { noQty.push(p.id); return; }
      prods.push({ p: p, bd: bd, qty: qty, why: why });
    });
    prods.forEach(function (x) {
      var b = x.bd.best, key = normText(b.place), worst = x.bd.rows[x.bd.rows.length - 1];
      var line = round2(b.unit * x.qty), sv = x.bd.rows.length > 1 ? round2((worst.unit - b.unit) * x.qty) : 0;
      var second = x.bd.rows.length > 1 ? x.bd.rows[1] : null;
      var st = stores[key] || (stores[key] = { key: key, place: b.place, items: [], total: 0, saves: 0 });
      if (stores[key].items.length === 0) order.push(key);
      st.items.push({ pid: x.p.id, name: x.p.name, unit: x.p.unit, qty: x.qty, why: x.why, unitPrice: b.unit, total: line, source: b.source, date: b.date, prices: x.bd.rows.length, second: second ? { place: second.place, unit: second.unit } : null, saves: sv });
      st.total = round2(st.total + line); st.saves = round2(st.saves + sv);
      total = round2(total + line); saves = round2(saves + sv); items++; if (x.bd.rows.length > 1) compared++;
      x.bd.rows.forEach(function (r) {
        var k = normText(r.place), c = cands[k] || (cands[k] = { place: r.place, total: 0, count: 0 });
        c.total = round2(c.total + r.unit * x.qty); c.count++;
      });
    });
    var list = order.map(function (k) { return stores[k]; }).sort(function (a, b) { return b.total - a.total; });
    // um comércio só: só vale se ele tem preço para todos os itens
    var one = null;
    Object.keys(cands).forEach(function (k) { var c = cands[k]; if (c.count === items && items > 0 && (!one || c.total < one.total)) one = { place: c.place, total: c.total, extra: round2(c.total - total) }; });
    list.forEach(function (st) { st.items.sort(function (a, b) { return a.name < b.name ? -1 : 1; }); });
    return { stores: list, total: total, saves: saves, items: items, compared: compared, onePlace: one && list.length > 1 ? one : null };
  }

  /* Nomes de comércio já usados (fornecedores + cotações), os mais recentes primeiro. */
  function knownPlaces(state) {
    var seen = {}, out = [];
    function add(n) { var k = normText(n); if (k && !seen[k]) { seen[k] = 1; out.push(String(n).trim()); } }
    (state.quotes || []).slice().reverse().forEach(function (q) { add(q.place); });
    (state.suppliers || []).forEach(function (x) { add(x.name); });
    return out;
  }

  function unitCost(state, pid) {
    var lines = [];
    (state.purchases || []).forEach(function (pu, idx) {
      (pu.items || []).forEach(function (it) {
        if (it.pid === pid && num(it.qty) > 0) lines.push({ date: pu.date, idx: idx, qty: num(it.qty), total: num(it.total) });
      });
    });
    if (!lines.length) return null;
    if (state.settings.costMode === 'avg') {
      var q = 0, t = 0;
      lines.forEach(function (l) { q += l.qty; t += l.total; });
      return q > 0 ? t / q : null;
    }
    var best = lines[0];
    lines.forEach(function (l) { if (l.date > best.date || (l.date === best.date && l.idx > best.idx)) best = l; });
    var qq = 0, tt = 0;
    lines.forEach(function (l) { if (l.idx === best.idx) { qq += l.qty; tt += l.total; } });
    return qq > 0 ? tt / qq : null;
  }

  function defaultItems(state) {
    var o = {};
    state.products.forEach(function (p) { if (num(p.perBasket) > 0 && !p.optional && !p.inactive) o[p.id] = num(p.perBasket); });
    // grupos (café, macarrão): a cesta padrão leva o total do grupo; se as marcas somam diferente, fica só a marca principal
    groupKeys(state).forEach(function (key) {
      if (key === 'arroz') return;
      var mem = groupReq(state, key), tot = groupTotal(state, key), sum = 0, main = null;
      mem.forEach(function (p) { sum += num(o[p.id]); if (!main || num(p.perBasket) > num(main.perBasket)) main = p; });
      if (!(tot > 0) || Math.abs(sum - tot) < 1e-9) return;
      mem.forEach(function (p) { delete o[p.id]; });
      if (main) o[main.id] = tot;
    });
    return o;
  }

  function basketCost(state, items) {
    items = items || defaultItems(state);
    var cost = 0, missing = [];
    Object.keys(items).forEach(function (pid) {
      var q = num(items[pid]);
      if (q <= 0) return;
      var c = unitCost(state, pid);
      if (c == null) missing.push(pid); else cost += q * c;
    });
    return { cost: cost, missing: missing };
  }

  /* ---------- reposição ---------- */
  function lastSupplier(state, pid) {
    var best = null;
    (state.purchases || []).forEach(function (pu, idx) {
      var has = (pu.items || []).some(function (it) { return it.pid === pid; });
      if (has && (!best || pu.date > best.date || (pu.date === best.date && idx > best.idx))) best = { date: pu.date, idx: idx, supplierId: pu.supplierId || '' };
    });
    return best ? best.supplierId : '';
  }

  /* tipo sem compra própria (ex.: arroz parboilizado): usa a última compra de outro tipo do mesmo item e avisa de onde veio */
  function groupCostFallback(state, p, cs) {
    if (!p.group) return null;
    var best = null;
    groupMembers(state, p.group).forEach(function (m) {
      if (m.id === p.id) return;
      var uc = unitCost(cs || state, m.id); if (uc == null) return;
      var last = null;
      (state.purchases || []).forEach(function (pu, idx) { if ((pu.items || []).some(function (it) { return it.pid === m.id; }) && (!last || pu.date > last.date || (pu.date === last.date && idx > last.idx))) last = { date: pu.date, idx: idx }; });
      if (last && (!best || last.date > best.date || (last.date === best.date && last.idx > best.idx))) best = { date: last.date, idx: last.idx, uc: uc, from: m.name, sup: lastSupplier(state, m.id) };
    });
    return best;
  }
  function wholeUp(x) { return x > EPS ? Math.ceil(x - EPS) : 0; }
  function replenish(state, T, d, opts) {
    d = d || derive(state);
    var cs = opts && opts.lastCost ? Object.assign({}, state, { settings: Object.assign({}, state.settings, { costMode: 'last' }) }) : state;
    T = Math.max(0, num(T));
    // opts.split = { grupo: { pid: cestas novas com aquele tipo } }: a pessoa diz quantas cestas levam cada tipo (ex.: arroz branco x parboilizado)
    var split = opts && opts.split, skip = (opts && opts.skip) || {}, falta = {};
    state.products.forEach(function (p) {
      if (p.group || p.optional || p.inactive || !(num(p.perBasket) > 0)) return;
      falta[p.id] = wholeUp(Math.max(0, T * p.perBasket - d.stock[p.id]));
    });
    groupKeys(state).forEach(function (key) {
      var mem = groupReq(state, key), tot = groupTotal(state, key);
      if (!(tot > 0)) return;
      var soldSum = mem.reduce(function (a, p) { return a + d.sold[p.id]; }, 0);
      var pbSum = mem.reduce(function (a, p) { return a + num(p.perBasket); }, 0);
      // cada marca/tipo usa o seu próprio estoque: a necessidade do grupo se reparte pelo histórico de vendas
      // e só depois desconta o que há de cada um (um tipo sobrando não cobre a falta do outro)
      mem.forEach(function (p) {
        var w = soldSum > 0 ? d.sold[p.id] / soldSum : (pbSum > 0 ? num(p.perBasket) / pbSum : 1 / mem.length);
        var cestas = split && split[key] ? num(d.total) * w + num(split[key][p.id]) : T * w;
        falta[p.id] = wholeUp(Math.max(0, cestas * tot - d.stock[p.id]));
      });
    });
    var rows = [];
    state.products.forEach(function (p) {
      if (!(p.id in falta) || skip[p.id]) return;
      var f = falta[p.id];
      var row = { pid: p.id, name: p.name, unit: p.unit, falta: r3(f), qty: 0, packs: null, packLabel: p.packLabel || '', supplierId: '', unitCost: null, cost: 0 };
      if (f > EPS) {
        // o fornecedor vende também a unidade solta: compra exatamente o que falta, sem fechar fardo
        row.qty = r3(f);
        row.supplierId = lastSupplier(state, p.id);
        row.unitCost = unitCost(cs, p.id);
        if (row.unitCost == null) {
          var gf = groupCostFallback(state, p, cs);
          if (gf) { row.unitCost = gf.uc; row.costFrom = gf.from; if (!row.supplierId) row.supplierId = gf.sup; }
        }
        row.cost = round2(row.qty * (row.unitCost || 0));
      }
      rows.push(row);
    });
    var need = rows.filter(function (r) { return r.qty > 0; });
    var map = {};
    need.forEach(function (r) {
      var k = r.supplierId || '';
      if (!map[k]) map[k] = { supplierId: k, name: k ? ((byId(state.suppliers, k) || {}).name || 'Fornecedor removido') : 'Sem fornecedor definido', items: [], total: 0 };
      map[k].items.push(r); map[k].total = round2(map[k].total + r.cost);
    });
    var groups = Object.keys(map).map(function (k) { return map[k]; });
    groups.sort(function (a, b) { return a.name.localeCompare(b.name, 'pt-BR'); });
    var total = round2(need.reduce(function (a, r) { return a + r.cost; }, 0));
    var unknown = need.filter(function (r) { return r.unitCost == null; }).length;
    return { rows: rows, items: need, groups: groups, total: total, unknownCost: unknown };
  }

  /* ---------- parcelas ---------- */
  function recebido(p) { return round2(p.paid ? p.amount : Math.min(num(p.amount), num(p.received))); }
  function aberto(p) { return round2(num(p.amount) - recebido(p)); }
  function isOpen(p) { return aberto(p) > 0.004; }
  function isOverdue(p, hoje) { return isOpen(p) && p.due < (hoje || today()); }

  function allParcels(state) {
    var rows = [];
    (state.sales || []).forEach(function (s) {
      (s.parcels || []).forEach(function (p) { rows.push({ sale: s, parcel: p, customerId: s.customerId }); });
    });
    return rows;
  }

  function customerBalance(state, customerId, hoje) {
    var open = 0, late = 0, count = 0;
    allParcels(state).forEach(function (r) {
      if (r.customerId !== customerId || !isOpen(r.parcel)) return;
      var a = aberto(r.parcel);
      open += a; count++;
      if (isOverdue(r.parcel, hoje)) late += a;
    });
    return { open: round2(open), late: round2(late), count: count };
  }

  /* parcelas em aberto que vencem de hoje até hoje + dias (ainda não atrasadas) */
  function dueSoon(state, hoje, days) {
    hoje = hoje || today(); var lim = addDays(hoje, Math.max(0, num(days)));
    return allParcels(state).filter(function (r) { return isOpen(r.parcel) && r.parcel.due >= hoje && r.parcel.due <= lim; })
      .sort(function (a, b) { return a.parcel.due < b.parcel.due ? -1 : a.parcel.due > b.parcel.due ? 1 : 0; });
  }
  /* mensagem de cobrança de uma parcela; {nome} {feira} {vencimento} {valor} {situacao} {pix} */
  function chargeText(state, row, hoje) {
    hoje = hoje || today();
    var c = byId(state.customers, row.customerId || row.sale.customerId), set = state.settings, pix = set.pixKey || '';
    var tpl = set.chargeMsg && set.chargeMsg.trim() ? set.chargeMsg : DEFAULT_CHARGE_MSG;
    if (!pix) tpl = tpl.replace(/[^.!?\n]*\{pix\}[^.!?\n]*[.!?]?/g, '');
    var first = c && c.name ? String(c.name).trim().split(/\s+/)[0] : '';
    return tpl.replace(/\{nome\}/g, first).replace(/\{feira\}/g, fdate(row.sale.date).slice(0, 5)).replace(/\{vencimento\}/g, fdate(row.parcel.due).slice(0, 5))
      .replace(/\{valor\}/g, money(aberto(row.parcel))).replace(/\{pix\}/g, pix).replace(/\{situacao\}/g, row.parcel.due < hoje ? 'venceu' : 'está vencendo')
      .replace(/[ \t]+\n/g, '\n').replace(/ {2,}/g, ' ').trim();
  }

  /* mensagem única com todas as parcelas em aberto (ou só as atrasadas) de um cliente */
  function chargeAllText(state, customerId, rows, hoje) {
    hoje = hoje || today();
    var c = byId(state.customers, customerId), first = c && c.name ? String(c.name).trim().split(/\s+/)[0] : '', pix = state.settings.pixKey || '', tot = 0;
    var lines = rows.map(function (r) {
      var v = aberto(r.parcel); tot += v;
      return '• Feira de ' + fdate(r.sale.date).slice(0, 5) + ': ' + money(v) + ', ' + (r.parcel.due < hoje ? 'venceu' : 'vence') + ' dia ' + fdate(r.parcel.due).slice(0, 5);
    });
    return 'Olá, ' + first + '! Passando para lembrar das parcelas em aberto:\n' + lines.join('\n') + '\nTotal: ' + money(tot) + '.' + (pix ? '\nPara pagar, chave Pix: ' + pix : '');
  }

  function lateSummary(state, hoje) {
    var count = 0, sum = 0;
    allParcels(state).forEach(function (r) {
      if (isOverdue(r.parcel, hoje)) { count++; sum += aberto(r.parcel); }
    });
    return { count: count, sum: round2(sum) };
  }

  /* leva os vencimentos das parcelas em aberto do cliente para o dia preferido (nunca antecipa) */
  function rescheduleToPayDay(state, customerId) {
    var c = byId(state.customers, customerId), n = 0;
    if (!c || !c.payDay) return 0;
    allParcels(state).forEach(function (r) {
      if (r.customerId !== customerId || !isOpen(r.parcel)) return;
      var nd = nextPayDay(r.parcel.due, c.payDay);
      if (nd !== r.parcel.due) { r.parcel.due = nd; n++; }
    });
    return n;
  }
  /* abate primeiro as parcelas abertas mais antigas */
  /* parcelas em aberto do cliente na ordem de baixa: a escolhida primeiro (se houver), depois as mais antigas */
  function receiveOrder(state, customerId, firstId) {
    var rows = allParcels(state).filter(function (r) { return r.customerId === customerId && isOpen(r.parcel); });
    rows.sort(function (a, b) {
      if (firstId) { var fa = a.parcel.id === firstId, fb = b.parcel.id === firstId; if (fa !== fb) return fa ? -1 : 1; }
      return a.parcel.due < b.parcel.due ? -1 : a.parcel.due > b.parcel.due ? 1 : (a.sale.date < b.sale.date ? -1 : a.sale.date > b.sale.date ? 1 : 0);
    });
    return rows;
  }
  /* prévia da distribuição de um valor: [{ sale, parcel, use, left }] sem alterar nada */
  function planReceive(state, customerId, value, firstId) {
    var rem = round2(value), out = [];
    if (!(rem > 0)) return out;
    receiveOrder(state, customerId, firstId).forEach(function (r) {
      if (rem <= 0.004) return;
      var open = aberto(r.parcel), use = round2(Math.min(open, rem));
      out.push({ sale: r.sale, parcel: r.parcel, use: use, left: round2(open - use) }); rem = round2(rem - use);
    });
    return out;
  }
  function receiveForCustomer(state, customerId, value, date, splits, firstId) {
    var rem = round2(value);
    var queue = (splits && splits.length ? splits : [{ amount: rem }]).map(function (x) { return { method: x.method, amount: x.amount }; });
    if (!(rem > 0)) return { applied: 0, leftover: 0 };
    var rows = receiveOrder(state, customerId, firstId);
    var applied = 0, entries = [];
    for (var i = 0; i < rows.length && rem > 0.004; i++) {
      var p = rows[i].parcel, open = aberto(p), use = round2(Math.min(open, rem));
      var need = use;
      while (need > 0.004 && queue.length) {
        var q = queue[0], t = round2(Math.min(need, q.amount));
        addPay(p, t, date, q.method); entries.push({ saleId: rows[i].sale.id, parcelId: p.id, amount: t, method: q.method, date: validISO(date) ? date : today() }); q.amount = round2(q.amount - t); need = round2(need - t);
        if (q.amount <= 0.004) queue.shift();
      }
      p.received = round2(num(p.received) + use);
      if (p.received >= p.amount - 0.004) { p.received = p.amount; p.paid = true; }
      rem = round2(rem - use); applied = round2(applied + use);
    }
    return { applied: applied, leftover: rem, entries: entries };
  }

  var METHODS = { pix: 'Pix', dinheiro: 'Dinheiro' };
  function methodName(m) { return METHODS[m] || 'Sem forma informada'; }
  function addPay(p, amount, date, method) {
    if (!(amount > 0.004)) return;
    var x = { date: validISO(date) ? date : today(), amount: round2(amount) };
    if (METHODS[method]) x.method = method;
    (p.pays = p.pays || []).push(x);
  }
  /* divide um valor entre Pix e dinheiro. mode: 'pix' | 'dinheiro' | 'dividir' (pix = valor no Pix) */
  function splitPay(total, mode, pix) {
    total = round2(total);
    if (mode === 'pix') return { splits: [{ method: 'pix', amount: total }] };
    if (mode === 'dinheiro') return { splits: [{ method: 'dinheiro', amount: total }] };
    if (mode !== 'dividir') return { error: 'Escolha a forma de pagamento.' };
    var v = typeof pix === 'number' ? pix : parseNum(pix);
    if (isNaN(v) || v <= 0 || v >= total - 0.004) return { error: 'Dividindo, o valor no Pix precisa ser maior que zero e menor que ' + money(total) + '.' };
    v = round2(v);
    return { splits: [{ method: 'pix', amount: v }, { method: 'dinheiro', amount: round2(total - v) }] };
  }
  /* recebe a parcela inteira ou só uma parte (amount): o restante continua em aberto */
  function receiveParcel(p, date, splits, amount) {
    var open = aberto(p), amt = amount == null ? open : round2(Math.min(open, num(amount)));
    if (!(amt > 0.004)) return 0;
    var list = splits && splits.length ? splits : [{ amount: amt }];
    var sum = list.reduce(function (a, x) { return a + x.amount; }, 0);
    if (Math.abs(sum - amt) > 0.01) list = [{ amount: amt }];
    list.forEach(function (x) { addPay(p, x.amount, date, x.method); });
    p.received = round2(num(p.received) + amt);
    if (p.received >= num(p.amount) - 0.004) { p.received = p.amount; p.paid = true; }
    return amt;
  }
  function undoParcel(p) { p.paid = false; p.received = 0; p.pays = []; }
  /* recebimentos de uma parcela, cada um com data. Parcelas antigas, sem data guardada, usam uma data estimada. */
  function paysOf(sale, p, hoje) {
    hoje = hoje || today();
    var list = (p.pays || []).map(function (x) { return { date: x.date, amount: num(x.amount), method: x.method }; });
    var got = list.reduce(function (a, x) { return a + x.amount; }, 0), diff = round2(recebido(p) - got);
    if (diff > 0.004) {
      var d = (p.kind === 'entrada' || p.kind === 'avista') ? sale.date : (p.due < hoje ? p.due : hoje);
      list.push({ date: d, amount: diff, est: true });
    }
    return list;
  }

  function parcelStatus(p, hoje) {
    hoje = hoje || today();
    var out = [];
    if (!isOpen(p)) { out.push({ cls: 'ok', text: 'Recebida' }); return out; }
    if (recebido(p) > 0.004) out.push({ cls: 'warn', text: 'Parcial' });
    var d = daysBetween(hoje, p.due);
    if (d < 0) out.push({ cls: 'bad', text: 'Atrasada ' + (-d) + ' d' });
    else if (d === 0) out.push({ cls: 'warn', text: 'Vence hoje' });
    else out.push({ cls: 'info', text: 'em ' + d + ' d' });
    return out;
  }

  /* gera as parcelas de uma venda */
  function buildParcels(o) {
    var total = round2(o.total), term = o.term, date = o.date;
    var entrada = round2(isNaN(o.entrada) ? 0 : o.entrada);
    if (entrada < 0) return { error: 'A entrada não pode ser negativa.' };
    var parcels = [];
    function mk(due, amount, paid, kind) {
      var p = { id: uid(), due: due, amount: round2(amount), paid: paid, received: paid ? round2(amount) : 0 };
      if (paid) {
        var sp = o.pay && o.pay.length ? o.pay : null;
        if (sp && Math.abs(sp.reduce(function (a, x) { return a + x.amount; }, 0) - amount) > 0.01) sp = null;
        p.pays = (sp || [{ amount: amount }]).map(function (x) { var y = { date: date, amount: round2(x.amount) }; if (METHODS[x.method]) y.method = x.method; return y; });
      }
      if (kind) p.kind = kind;
      return p;
    }
    if (term === 'avista') {
      if (total > 0) parcels.push(mk(date, total, true, 'avista'));
      return { parcels: parcels };
    }
    if (entrada > total + 0.004) return { error: 'A entrada (' + money(entrada) + ') é maior que o total da venda (' + money(total) + ').' };
    if (entrada > 0.004) parcels.push(mk(date, entrada, true, 'entrada'));
    var rest = round2(total - entrada);
    if (rest <= 0.004) return { parcels: parcels };
    // vencimentos escolhidos (o.dues, na ordem das parcelas em aberto) valem no lugar dos padrões
    var dues = Array.isArray(o.dues) ? o.dues : [];
    function dueAt(i, def) { return validISO(dues[i]) ? dues[i] : (o.payDay && def ? nextPayDay(def, o.payDay) : def); }
    if (term === '30-60') {
      var p1 = Math.floor(rest * 100 / 2 + 1e-9) / 100, p2 = round2(rest - p1);
      parcels.push(mk(dueAt(0, addDays(date, 30)), p1, false));
      parcels.push(mk(dueAt(1, addDays(date, 60)), p2, false));
    } else if (term === '30') {
      parcels.push(mk(dueAt(0, addDays(date, 30)), rest, false));
    } else if (term === 'fiado') {
      var fd = validISO(dues[0]) ? dues[0] : o.fiadoDue;
      if (!validISO(fd)) return { error: 'Informe o vencimento do fiado.' };
      parcels.push(mk(fd, rest, false));
    } else return { error: 'Prazo inválido.' };
    var bad = parcels.filter(function (p) { return !p.paid && p.due < date; })[0];
    if (bad) return { error: 'O vencimento não pode ser antes da data da venda (' + fdate(date) + ').' };
    return { parcels: parcels };
  }

  /* ---------- venda ---------- */
  function isRice(p) { return p.group === 'arroz'; }
  // modo de um grupo nos itens: id do produto (só ele) ou 'mix' (quantidades misturadas)
  function detectGroup(state, key, items) {
    var mem = groupMembers(state, key), tot = groupTotal(state, key);
    for (var i = 0; i < mem.length; i++) {
      var ok = Math.abs(num(items[mem[i].id]) - tot) < 1e-9;
      for (var j = 0; j < mem.length && ok; j++) if (j !== i && num(items[mem[j].id]) > 1e-9) ok = false;
      if (ok) return mem[i].id;
    }
    return 'mix';
  }
  function setGroupMode(state, key, mode, items) {
    var tot = groupTotal(state, key);
    var rq = groupReq(state, key), req = rq.map(function (p) { return p.id; }), rsum = rq.reduce(function (a, p) { return a + num(p.perBasket); }, 0), main = rq.slice().sort(function (a, b) { return num(b.perBasket) - num(a.perBasket); })[0];
    // mix só com as marcas obrigatórias; se elas não somam o total do grupo (ex.: só 1 obrigatória), a principal leva tudo
    var fit = Math.abs(rsum - tot) < 1e-9;
    groupMembers(state, key).forEach(function (p) { items[p.id] = mode === 'mix' ? (req.indexOf(p.id) < 0 ? 0 : fit ? num(p.perBasket) : (main && p.id === main.id ? tot : 0)) : (p.id === mode ? tot : 0); });
  }

  function buildSaleItems(state, customer, riceMode) {
    var items = defaultItems(state);
    if (customer && customer.mods) Object.keys(customer.mods).forEach(function (pid) { if (byId(state.products, pid)) items[pid] = num(customer.mods[pid]); });
    if (riceMode && riceMode !== 'mix') setGroupMode(state, 'arroz', riceMode, items);
    Object.keys(FIXED_GROUPS).forEach(function (k) {
      var fp = fixedProduct(state, k); if (!fp) return;
      var tot = groupTotal(state, k);
      groupMembers(state, k).forEach(function (p) { delete items[p.id]; });
      if (tot > 0) items[fp.id] = tot;
    });
    return items;
  }

  function diffMods(state, items) {
    var def = defaultItems(state), mods = [];
    state.products.forEach(function (p) {
      var a = num(def[p.id]), b = num(items[p.id]);
      if (Math.abs(a - b) > EPS) mods.push({ pid: p.id, de: a, para: b });
    });
    return mods;
  }

  function checkSale(state, qty, items, d) {
    d = d || derive(state);
    var errors = [], lines = [];
    state.products.forEach(function (p) {
      var per = num(items[p.id]);
      if (per <= 0) return;
      var need = r6(qty * per), have = d.stock[p.id];
      lines.push({ pid: p.id, name: p.name, unit: p.unit, need: need, have: have, ok: need <= have + 1e-9 });
    });
    var grps = groupKeys(state).map(function (key) {
      var tot = groupTotal(state, key), unit = groupUnit(state, key);
      var sum = groupMembers(state, key).reduce(function (a, p) { return a + num(items[p.id]); }, 0);
      var ok = !(tot > 0) || groupMembers(state, key).length < 2 || !!FIXED_GROUPS[key] || Math.abs(sum - tot) < 1e-6; // com uma marca só, a quantidade é livre
      if (!ok) errors.push('O ' + GROUPS[key].toLowerCase() + ' da cesta deve somar ' + fnum(tot) + ' ' + unit + ' (hoje soma ' + fnum(sum) + ' ' + unit + ').');
      return { key: key, name: GROUPS[key], sum: sum, total: tot, unit: unit, ok: ok };
    });
    lines.forEach(function (l) {
      if (!l.ok) errors.push('Estoque insuficiente de ' + l.name + ': precisa de ' + fnum(l.need) + ' ' + l.unit + ' e há ' + fnum(Math.max(0, l.have)) + ' ' + l.unit + '.');
    });
    return { errors: errors, lines: lines, groups: grps };
  }

  function makeSale(state, input) {
    var qty = input.qty;
    if (!(qty >= 1) || Math.floor(qty) !== qty) return { errors: ['Informe um número inteiro de cestas (mínimo 1).'] };
    if (!validISO(input.date)) return { errors: ['Informe a data da venda.'] };
    if (!(input.price >= 0) || isNaN(input.price)) return { errors: ['Informe o preço por cesta.'] };
    var customer = input.customerId ? byId(state.customers, input.customerId) : null;
    var newName = String(input.newName || '').trim();
    if (!customer && !newName) return { errors: ['Escolha um cliente ou informe o nome do novo cliente.'] };
    var chk = checkSale(state, qty, input.items);
    // estoque curto pode ser só falta de lançamento: com a confirmação da pessoa a venda segue e o saldo fica negativo até a conferência
    var cerr = input.allowShort ? chk.errors.filter(function (m) { return m.indexOf('Estoque insuficiente') !== 0; }) : chk.errors;
    if (cerr.length) return { errors: chk.errors };
    var total = round2(qty * input.price);
    var pr = buildParcels({ payDay: customer ? customer.payDay : 0, total: total, term: input.term, date: input.date, entrada: input.entrada, fiadoDue: input.fiadoDue, dues: input.dues, pay: input.pay });
    if (pr.error) return { errors: [pr.error] };
    var newCustomer = null;
    if (!customer) {
      var exist = state.customers.filter(function (c) { return c.name.toLowerCase() === newName.toLowerCase(); })[0];
      if (exist) customer = exist; else { newCustomer = { id: uid(), name: newName, phone: '', address: '', note: '', mods: {} }; customer = newCustomer; }
    }
    var items = {};
    Object.keys(input.items).forEach(function (pid) { if (num(input.items[pid]) > 0) items[pid] = num(input.items[pid]); });
    var notes = {};
    Object.keys(input.notes || {}).forEach(function (pid) { var t = String(input.notes[pid] || '').trim(); if (t && items[pid]) notes[pid] = t.slice(0, 60); });
    var sale = {
      id: uid(), date: input.date, qty: qty, price: round2(input.price),
      costSnap: round2(basketCost(state, items).cost), customerId: customer.id,
      items: items, mods: diffMods(state, items), parcels: pr.parcels
    };
    if (input.term === 'fiado') sale.fiado = true;
    if (Object.keys(notes).length) sale.itemNotes = notes;
    return { sale: sale, newCustomer: newCustomer, errors: [] };
  }



  /* ---------- planejamento: quanto investir e quando o dinheiro volta ---------- */
  var PLAN_TERMS = { '30-60': [[1, 0.5], [2, 0.5]], avista: [[0, 1]], '30': [[1, 1]], fiado: [[2, 1]] };
  function monthIdx(key) { return Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1; }
  function planDefaults(state, hoje) {
    hoje = hoje || today();
    var recent = {}, last = null;
    (state.sales || []).forEach(function (sa) {
      if (daysBetween(sa.date, hoje) <= 60 && sa.customerId) recent[sa.customerId] = 1;
      if (!last || sa.date > last.date) last = sa;
    });
    var firstExp = null, expTot = 0;
    (state.expenses || []).forEach(function (x) { expTot += num(x.amount); if (!firstExp || x.date < firstExp) firstExp = x.date; });
    var months = firstExp ? Math.max(1, monthIdx(monthKey(hoje)) - monthIdx(monthKey(firstExp)) + 1) : 1;
    return {
      target: 15, start: Object.keys(recent).length, perMonth: 1, newPerMonth: 3, months: 6,
      price: last ? num(last.price) : num(state.settings.price),
      term: PLAN_TERMS[state.settings.term] ? state.settings.term : '30-60',
      expMonthly: round2(expTot / months)
    };
  }
  function planner(state, input, hoje) {
    hoje = hoje || today();
    var d = planDefaults(state, hoje), pl = Object.assign({}, d);
    Object.keys(input || {}).forEach(function (k) {
      var v = input[k]; if (v === '' || v == null) return;
      if (k === 'term') { pl[k] = v; return; }
      var n = typeof v === 'string' ? parseNum(v) : v;
      if (typeof n === 'number' && isFinite(n) && n >= 0) pl[k] = n;
    });
    pl.months = Math.max(1, Math.min(12, Math.round(pl.months)));
    if (!PLAN_TERMS[pl.term]) pl.term = '30-60';
    var pat = PLAN_TERMS[pl.term], minCover = num(state.settings.minCover);
    var bc = basketCost(state, defaultItems(state)), cost = round2(bc.cost);
    var dv = derive(state), stock = dv.total, cf = cashflow(state, null, null, hoje), cur = monthKey(hoje), c0 = monthIdx(cur);
    var rows = [], i;
    for (i = 0; i < pl.months; i++) {
      var key = monthAdd(cur, i);
      rows.push({ key: key, label: fmonth(key), clients: 0, cestas: 0, revenue: 0, rcvOld: 0, rcvNew: 0, bills: 0, buy: 0, exp: round2(pl.expMonthly), net: 0, balance: 0, profit: 0, profitCum: 0, stock: 0 });
    }
    allParcels(state).forEach(function (r) {
      var a = aberto(r.parcel); if (a <= 0.004) return;
      var k = monthIdx(monthKey(r.parcel.due)) - c0; if (k < 0) k = 0;
      if (k < rows.length) rows[k].rcvOld += a;
    });
    (state.payables || []).forEach(function (b) {
      var a = billOpen(b); if (a <= 0.004) return;
      var k = monthIdx(monthKey(b.due)) - c0; if (k < 0) k = 0;
      if (k < rows.length) rows[k].bills += a;
    });
    var bal = cf.balance, cum = 0, st = stock, minBal = bal, minKey = null;
    rows.forEach(function (r, n) {
      r.clients = Math.min(pl.target, pl.start + pl.newPerMonth * n);
      r.cestas = round2(r.clients * pl.perMonth);
      r.revenue = round2(r.cestas * pl.price);
      pat.forEach(function (x) { var k = n + x[0]; if (k < rows.length) rows[k].rcvNew += r.revenue * x[1]; });
      var need = r.cestas + minCover, buyQty = Math.max(0, Math.ceil(need - st - 1e-9));
      r.buy = round2(buyQty * cost); st = st + buyQty - r.cestas; r.stock = Math.floor(st + 1e-9);
      r.profit = round2(r.revenue - r.cestas * cost - r.exp);
    });
    rows.forEach(function (r) {
      r.rcvOld = round2(r.rcvOld); r.rcvNew = round2(r.rcvNew); r.bills = round2(r.bills);
      r.in = round2(r.rcvOld + r.rcvNew); r.out = round2(r.buy + r.bills + r.exp);
      r.net = round2(r.in - r.out); bal = round2(bal + r.net); r.balance = bal;
      cum = round2(cum + r.profit); r.profitCum = cum;
      if (bal < minBal) { minBal = bal; minKey = r.key; }
    });
    var oc = ownerCapital(state), net = dashboard(state, 'tudo', hoje).cur.net, payback = null;
    if (oc.total > 0) { for (i = 0; i < rows.length; i++) if (round2(net + rows[i].profitCum) >= oc.total) { payback = rows[i].key; break; } }
    var firstPos = null;
    rows.forEach(function (r) { if (firstPos === null && r.net >= 0 && r.balance >= 0 && r.cestas > 0) firstPos = r.key; });
    var steadyCestas = round2(pl.target * pl.perMonth);
    return {
      input: pl, defaults: d, cost: cost, missing: bc.missing, margin: round2(pl.price - cost), marginPct: pl.price > 0 ? (pl.price - cost) / pl.price : 0,
      stockBaskets: stock, steadyCestas: steadyCestas, steadyMonthly: round2(steadyCestas * cost), buyNow: round2(Math.max(0, Math.ceil(steadyCestas + minCover - stock - 1e-9)) * cost),
      reserve: round2(minCover * cost), opening: cf.balance, rows: rows, minBalance: minBal, minKey: minKey, fundingNeed: round2(Math.max(0, -minBal)),
      endBalance: rows.length ? rows[rows.length - 1].balance : cf.balance, profitTotal: rows.length ? rows[rows.length - 1].profitCum : 0,
      invested: oc.total, payback: payback, balancedFrom: firstPos
    };
  }

  /* ---------- editar data de um recebimento ---------- */
  /* Fixa a data do recebimento n da parcela. Parcelas antigas (data estimada) passam a ter data guardada. */
  function setPayDate(sale, p, idx, date, hoje) {
    hoje = hoje || today();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) || isNaN(new Date(date + 'T00:00:00Z').getTime())) return { error: 'Informe uma data válida.' };
    if (date > hoje) return { error: 'A data do recebimento não pode ser no futuro.' };
    var list = paysOf(sale, p, hoje);
    if (!list[idx]) return { error: 'Recebimento não encontrado.' };
    list[idx].date = date;
    p.pays = list.map(function (x) { var o = { date: x.date, amount: x.amount }; if (x.method) o.method = x.method; return o; });
    return { ok: true };
  }

  /* Muda a data prevista (vencimento) de uma parcela ainda não recebida por inteiro. */
  function setDue(p, date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) || isNaN(new Date(date + 'T00:00:00Z').getTime())) return { error: 'Informe uma data válida.' };
    p.due = date; return { ok: true };
  }

  /* ---------- troca na cesta: o que tirar para manter o custo (e o lucro) da cesta padrão ---------- */
  function swapAdvice(state, items, price) {
    var def = defaultItems(state), std = basketCost(state, def), cur = basketCost(state, items);
    var out = { stdCost: round2(std.cost), cost: round2(cur.cost), delta: round2(cur.cost - std.cost), missing: std.missing.concat(cur.missing), options: [], price: price };
    if (out.missing.length) return out;
    if (out.delta <= 0.004) return out;
    out.priceUp = out.delta;
    var cands = [];
    state.products.forEach(function (p) {
      var q = num(items[p.id]), uc = unitCost(state, p.id);
      if (p.group || p.cat === 'Embalagens' || q <= 0 || uc == null || uc <= 0) return;
      if (q > num(def[p.id]) + EPS) return; /* item que o cliente aumentou não entra na lista de cortes */
      var step = p.unit === 'kg' ? 0.5 : 1, levels = [];
      for (var r = step; r < q - EPS; r += step) levels.push(r);
      levels.push(q);
      cands.push({ pid: p.id, name: p.name, unit: p.unit, from: q, uc: uc, levels: levels });
    });
    var sols = [];
    (function walk(start, chosen, removed) {
      if (chosen.length) sols.push({ removals: chosen.slice(), removed: removed });
      if (chosen.length >= 3) return;
      for (var i = start; i < cands.length; i++) {
        var c = cands[i];
        for (var j = 0; j < c.levels.length; j++) {
          var cost = round2(c.levels[j] * c.uc);
          chosen.push({ pid: c.pid, name: c.name, unit: c.unit, from: c.from, to: round2(c.from - c.levels[j]), qty: c.levels[j], cost: cost });
          walk(i + 1, chosen, removed + cost);
          chosen.pop();
        }
      }
    })(0, [], 0);
    sols.forEach(function (x) { x.after = round2(out.cost - x.removed); x.diff = round2(x.after - out.stdCost); });
    var tol = Math.max(1, out.delta * 0.15);
    sols = sols.filter(function (x) { return Math.abs(x.diff) <= tol; });
    /* prefere o que fecha a conta mais certinho; empatando, poucos itens, tirando antes limpeza/higiene que alimento e itens inteiros em vez de pedaços */
    var food = function (x) { return x.removals.filter(function (r) { var pr = byId(state.products, r.pid); return pr && pr.cat === 'Alimentos'; }).length; };
    var parts = function (x) { return x.removals.filter(function (r) { return r.to > EPS; }).length; };
    sols.sort(function (a, b) {
      return (Math.round(Math.abs(a.diff) * 2) - Math.round(Math.abs(b.diff) * 2)) || (a.removals.length - b.removals.length) || (food(a) - food(b)) || (parts(a) - parts(b)) || (Math.abs(a.diff) - Math.abs(b.diff));
    });
    out.options = sols.slice(0, 4);
    return out;
  }

  function saleTotal(s) { return round2(num(s.qty) * num(s.price)); }
  function saleProfit(s) { return round2(saleTotal(s) - num(s.qty) * num(s.costSnap)); }

  /* ---------- painel ---------- */
  /* ---------- painel (dashboard) ---------- */
  function monthAdd(key, n) {
    var y = Number(key.slice(0, 4)), m = Number(key.slice(5, 7)) - 1 + n;
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    return y + '-' + (m + 1 < 10 ? '0' : '') + (m + 1);
  }
  function monthEnd(key) { return addDays(monthAdd(key, 1) + '-01', -1); }
  /* período escolhido e o período anterior equivalente, para comparar */
  function periodRange(kind, hoje) {
    var cur = monthKey(hoje), r;
    if (kind === 'mes_ant') { var k1 = monthAdd(cur, -1), k2 = monthAdd(cur, -2); r = { from: k1 + '-01', to: monthEnd(k1), pfrom: k2 + '-01', pto: monthEnd(k2), label: fmonth(k1), plabel: fmonth(k2) }; }
    else if (kind === '3m') { var a = monthAdd(cur, -2), b = monthAdd(cur, -5), c = monthAdd(cur, -3); r = { from: a + '-01', to: monthEnd(cur), pfrom: b + '-01', pto: monthEnd(c), label: 'últimos 3 meses', plabel: '3 meses anteriores' }; }
    else if (kind === 'tudo') r = { from: '0000-01-01', to: '9999-12-31', pfrom: null, pto: null, label: 'tudo', plabel: '' };
    else { var p1 = monthAdd(cur, -1); r = { from: cur + '-01', to: monthEnd(cur), pfrom: p1 + '-01', pto: monthEnd(p1), label: 'este mês', plabel: 'mês passado' }; }
    return r;
  }
  function salesMetrics(state, from, to) {
    var rev = 0, qty = 0, n = 0, cost = 0, missing = false, custs = {};
    (state.sales || []).forEach(function (sa) {
      if (!from || sa.date < from || sa.date > to) return;
      var bc = basketCost(state, sa.items);
      rev += saleTotal(sa); qty += num(sa.qty); n++; cost += num(sa.qty) * bc.cost; if (bc.missing.length) missing = true;
      if (sa.customerId) custs[sa.customerId] = 1;
    });
    rev = round2(rev); cost = round2(cost);
    var profit = round2(rev - cost);
    return { revenue: rev, qty: r3(qty), sales: n, cost: cost, profit: profit, margin: rev > 0 ? profit / rev : 0, ticket: n ? round2(rev / n) : 0, customers: Object.keys(custs).length, partialCost: missing };
  }
  /* recebimentos e vencimentos de um período */
  function receiptsMetrics(state, from, to, hoje) {
    var got = 0, n = 0, est = false, due = 0, open = 0, dueN = 0, by = { pix: 0, dinheiro: 0, outro: 0 };
    allParcels(state).forEach(function (r) {
      paysOf(r.sale, r.parcel, hoje).forEach(function (x) {
        if (x.date >= from && x.date <= to) { got += x.amount; n++; if (x.est) est = true; by[METHODS[x.method] ? x.method : 'outro'] += x.amount; }
      });
      if (!r.parcel.kind && r.parcel.due >= from && r.parcel.due <= to) { due += num(r.parcel.amount); open += aberto(r.parcel); dueN++; }
    });
    return { received: round2(got), byMethod: { pix: round2(by.pix), dinheiro: round2(by.dinheiro), outro: round2(by.outro) }, count: n, estimated: est, due: round2(due), dueOpen: round2(open), dueCount: dueN };
  }
  /* variação em relação ao período anterior: { pct, dir } ; dir = 'up' | 'down' | 'flat' | 'new' | 'none' */
  function variation(cur, prev) {
    if (prev == null) return { dir: 'none', pct: 0 };
    if (Math.abs(prev) < 0.005) return Math.abs(cur) < 0.005 ? { dir: 'flat', pct: 0 } : { dir: 'new', pct: 0 };
    var pct = (cur - prev) / Math.abs(prev) * 100;
    return { dir: Math.abs(pct) < 0.05 ? 'flat' : pct > 0 ? 'up' : 'down', pct: Math.round(pct * 10) / 10 };
  }
  function dashboard(state, kind, hoje) {
    hoje = hoje || today();
    var rg = periodRange(kind, hoje);
    var cur = salesMetrics(state, rg.from, rg.to), prev = rg.pfrom ? salesMetrics(state, rg.pfrom, rg.pto) : null;
    cur.flow = cashflow(state, rg.from, rg.to, hoje);
    cur.expenses = expensesSummary(state, rg.from, rg.to); cur.net = round2(cur.profit - cur.expenses.total);
    if (prev) { prev.expenses = expensesSummary(state, rg.pfrom, rg.pto); prev.net = round2(prev.profit - prev.expenses.total); }
    cur.rcv = receiptsMetrics(state, rg.from, rg.to, hoje); if (prev) prev.rcv = receiptsMetrics(state, rg.pfrom, rg.pto, hoje);
    var cmp = {};
    ['revenue', 'profit', 'qty', 'ticket', 'margin'].forEach(function (k) { cmp[k] = variation(cur[k], prev ? prev[k] : null); });

    // últimos 6 meses
    var thisKey = monthKey(hoje), series = [];
    for (var i = 5; i >= 0; i--) {
      var k = monthAdd(thisKey, -i), m = salesMetrics(state, k + '-01', monthEnd(k)), pur = 0;
      (state.purchases || []).forEach(function (pu) { if (monthKey(pu.date) === k) (pu.items || []).forEach(function (it) { pur += num(it.total); }); });
      series.push({ key: k, revenue: m.revenue, profit: m.profit, purchases: round2(pur) });
    }

    // contas a receber
    var open = 0, late = 0, lateCount = 0, d7 = 0, d30 = 0, aging = [0, 0, 0, 0], future = {}, debtors = {};
    allParcels(state).forEach(function (r) {
      var a = aberto(r.parcel); if (a <= 0.004) return;
      open += a;
      var dd = daysBetween(hoje, r.parcel.due);
      var cid = r.customerId || '';
      var db = debtors[cid] || (debtors[cid] = { customerId: cid, open: 0, late: 0, oldest: 0, parcels: 0 });
      db.open += a; db.parcels++;
      if (dd < 0) {
        late += a; lateCount++; db.late += a; db.oldest = Math.max(db.oldest, -dd);
        var days = -dd; aging[days <= 15 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : 3] += a;
      } else {
        if (dd <= 7) d7 += a;
        if (dd <= 30) d30 += a;
        var mk = monthKey(r.parcel.due); future[mk] = (future[mk] || 0) + a;
      }
    });
    var months = [];
    for (var j = 0; j < 6; j++) { var kk = monthAdd(thisKey, j); months.push({ key: kk, amount: round2(future[kk] || 0) }); }
    var list = Object.keys(debtors).map(function (c) { var d = debtors[c]; d.open = round2(d.open); d.late = round2(d.late); return d; });
    list.sort(function (x, y) { return y.late - x.late || y.open - x.open; });
    cmp.net = variation(cur.net, prev ? prev.net : null); cmp.expenses = variation(cur.expenses.total, prev ? prev.expenses.total : null);
    cmp.received = variation(cur.rcv.received, prev ? prev.rcv.received : null);
    return {
      payables: payablesSummary(state, hoje), cashNow: cashflow(state, null, null, hoje),
      range: rg, cur: cur, prev: prev, cmp: cmp, series: series,
      receivable: { open: round2(open), late: round2(late), lateCount: lateCount, latePct: open > 0 ? late / open : 0, next7: round2(d7), next30: round2(d30), aging: aging.map(round2), months: months },
      debtors: list
    };
  }

  function cash(state) {
    var invested = 0, got = 0, open = 0, late = 0, hoje = today();
    (state.purchases || []).forEach(function (pu) { (pu.items || []).forEach(function (it) { invested += num(it.total); }); });
    allParcels(state).forEach(function (r) {
      got += recebido(r.parcel);
      var a = aberto(r.parcel);
      if (a > 0.004) { open += a; if (r.parcel.due < hoje) late += a; }
    });
    return { invested: round2(invested), received: round2(got), open: round2(open), late: round2(late), balance: round2(got - invested) };
  }

  /* ---------- contas a pagar e fluxo de caixa ---------- */
  function billPaid(b) { return round2((b.pays || []).reduce(function (a, x) { return a + num(x.amount); }, 0)); }
  function billOpen(b) { return round2(Math.max(0, num(b.amount) - billPaid(b))); }
  function billIsOpen(b) { return billOpen(b) > 0.004; }
  function payBill(b, date, method, from) {
    var amt = billOpen(b); if (!(amt > 0.004)) return 0;
    var x = { date: validISO(date) ? date : today(), amount: amt, from: from === 'pessoal' ? 'pessoal' : 'caixa' };
    if (METHODS[method]) x.method = method;
    (b.pays = b.pays || []).push(x); return amt;
  }
  /* paga a conta com uma ou mais formas (Pix/dinheiro) */
  function payBillSplit(b, date, splits, from) {
    var open = billOpen(b); if (!(open > 0.004)) return 0;
    var list = splits && splits.length ? splits : [{ amount: open }];
    if (Math.abs(list.reduce(function (a, x) { return a + x.amount; }, 0) - open) > 0.01) list = [{ amount: open }];
    list.forEach(function (sp) {
      var x = { date: validISO(date) ? date : today(), amount: round2(sp.amount), from: from === 'pessoal' ? 'pessoal' : 'caixa' };
      if (METHODS[sp.method]) x.method = sp.method; (b.pays = b.pays || []).push(x);
    });
    return open;
  }
  function undoBill(b) { b.pays = []; }
  function billStatus(b, hoje) {
    hoje = hoje || today();
    if (!billIsOpen(b)) return [{ cls: 'ok', text: 'Paga' }];
    var d = daysBetween(hoje, b.due), out = [];
    if (billPaid(b) > 0.004) out.push({ cls: 'warn', text: 'Parcial' });
    if (d < 0) out.push({ cls: 'bad', text: 'Vencida há ' + (-d) + ' d' });
    else if (d === 0) out.push({ cls: 'warn', text: 'Vence hoje' });
    else out.push({ cls: 'info', text: 'vence em ' + d + ' d' });
    return out;
  }
  function payablesSummary(state, hoje) {
    hoje = hoje || today();
    var open = 0, late = 0, lateCount = 0, d7 = 0, d30 = 0, n = 0;
    (state.payables || []).forEach(function (b) {
      var a = billOpen(b); if (a <= 0.004) return;
      open += a; n++;
      var dd = daysBetween(hoje, b.due);
      if (dd < 0) { late += a; lateCount++; } else { if (dd <= 7) d7 += a; if (dd <= 30) d30 += a; }
    });
    return { open: round2(open), count: n, late: round2(late), lateCount: lateCount, next7: round2(d7), next30: round2(d30) };
  }
  function purchaseTotal(pu) { return round2((pu.items || []).reduce(function (a, i) { return a + num(i.total); }, 0)); }
  /* Para onde foi o dinheiro entre from e to (inclusive). Só conta o que saiu do caixa da feira. */
  function cashflow(state, from, to, hoje) {
    from = from || '0000-01-01'; to = to || '9999-12-31';
    var inn = 0, buy = 0, billsBuy = 0, billsOther = 0, wd = 0, inBy = { pix: 0, dinheiro: 0, outro: 0 }, pBuy = 0, pBills = 0, pExp = 0;
    allParcels(state).forEach(function (r) {
      paysOf(r.sale, r.parcel, hoje).forEach(function (x) { if (x.date >= from && x.date <= to) { inn += x.amount; inBy[METHODS[x.method] ? x.method : 'outro'] += x.amount; } });
    });
    (state.purchases || []).forEach(function (pu) {
      if (pu.payableId) return;
      if (pu.date < from || pu.date > to) return;
      if (pu.paidFrom === 'pessoal') pBuy += purchaseTotal(pu); else buy += purchaseTotal(pu);
    });
    (state.payables || []).forEach(function (b) {
      (b.pays || []).forEach(function (x) {
        if (x.date < from || x.date > to) return;
        if (x.from === 'pessoal') { pBills += x.amount; return; }
        if (b.purchaseId) billsBuy += x.amount; else billsOther += x.amount;
      });
    });
    (state.withdrawals || []).forEach(function (w) { if (w.date >= from && w.date <= to) wd += w.amount; });
    var contrib = 0, es = expensesSummary(state, from, to), exp = es.caixa; pExp = round2(es.total - es.caixa);
    (state.contributions || []).forEach(function (w) { if (w.date >= from && w.date <= to) contrib += w.amount; });
    var fixIn = 0, fixOut = 0;
    (state.cashFixes || []).forEach(function (x) { if (x.date >= from && x.date <= to) { if (x.delta > 0) fixIn += x.delta; else fixOut -= x.delta; } });
    fixIn = round2(fixIn); fixOut = round2(fixOut);
    var reinvested = round2(buy + billsBuy), out = round2(reinvested + billsOther + wd + exp);
    /* Suprimento = dinheiro seu que entra no caixa: aportes + tudo o que você pagou do bolso (que entra e sai no mesmo ato). */
    var pocket = round2(pBuy + pBills + pExp), supply = round2(contrib + pocket), entradas = round2(inn + supply + fixIn), saidas = round2(out + pocket + fixOut);
    return { supply: supply, pocket: pocket, pocketBuy: round2(pBuy), pocketBills: round2(pBills), pocketExpenses: pExp, entradas: entradas, saidas: saidas, contributed: round2(contrib), received: round2(inn), receivedBy: { pix: round2(inBy.pix), dinheiro: round2(inBy.dinheiro), outro: round2(inBy.outro) }, reinvested: reinvested, bills: round2(billsOther), expenses: round2(exp), withdrawn: round2(wd), out: out, fixIn: fixIn, fixOut: fixOut, balance: round2(inn + contrib + fixIn - out - fixOut) };
  }

  /* Saldo do caixa separado por forma (Pix / dinheiro). Suprimento pago do bolso entra e sai no mesmo ato, então não pesa aqui.
     O que não tem forma informada fica em "outro"; a soma das três é igual a cashflow().balance. */
  function cashByMethod(state, hoje) {
    var m = { pix: { in: 0, out: 0 }, dinheiro: { in: 0, out: 0 }, outro: { in: 0, out: 0 } };
    function k(x) { return METHODS[x] ? x : 'outro'; }
    allParcels(state).forEach(function (r) { paysOf(r.sale, r.parcel, hoje).forEach(function (x) { m[k(x.method)].in += x.amount; }); });
    (state.contributions || []).forEach(function (w) { m[k(w.method)].in += w.amount; });
    (state.purchases || []).forEach(function (pu) { if (!pu.payableId && pu.paidFrom !== 'pessoal') m[k(pu.method)].out += purchaseTotal(pu); });
    (state.payables || []).forEach(function (b) { (b.pays || []).forEach(function (x) { if (x.from !== 'pessoal') m[k(x.method)].out += x.amount; }); });
    (state.expenses || []).forEach(function (x) { if (x.from !== 'pessoal') m[k(x.method)].out += x.amount; });
    (state.withdrawals || []).forEach(function (w) { m[k(w.method)].out += w.amount; });
    (state.cashFixes || []).forEach(function (x) { if (x.delta > 0) m[k(x.method)].in += x.delta; else m[k(x.method)].out -= x.delta; });
    (state.transfers || []).forEach(function (x) { m.dinheiro.out += x.amount; m.pix.in += x.amount; });
    var r = { balance: 0 };
    ['pix', 'dinheiro', 'outro'].forEach(function (q) { r[q] = { in: round2(m[q].in), out: round2(m[q].out), balance: round2(m[q].in - m[q].out) }; r.balance = round2(r.balance + r[q].balance); });
    return r;
  }

  /* Extrato do caixa: cada entrada e saída, na ordem, com o saldo corrente. O saldo final é o mesmo de cashflow().balance. */
  function cashLedger(state, hoje) {
    hoje = hoje || today();
    var rows = [], seq = 0;
    function add(date, kind, label, amount, method, ref, to) { var r = { date: date, kind: kind, label: label, amount: round2(amount), seq: seq++ }; if (to) r.to = to; if (ref) { r.method = METHODS[method] ? method : ''; r.ref = ref; } rows.push(r); }
    allParcels(state).forEach(function (r) {
      var cu = r.sale && byId(state.customers, r.sale.customerId), nm = cu ? cu.name : (r.sale && (r.sale.customerName || r.sale.customer) || '');
      paysOf(r.sale, r.parcel, hoje).forEach(function (x, i) { add(x.date, 'recebido', 'Recebimento' + (nm ? ' · ' + nm : ''), x.amount, x.method, x.est ? null : { t: 'pay', sale: r.sale.id, parcel: r.parcel.id, i: i }, { k: 'sale', id: r.sale.id }); });
    });
    (state.contributions || []).forEach(function (w) { add(w.date, 'suprimento', 'Suprimento' + (w.note ? ' · ' + w.note : ''), w.amount, w.method, { t: 'ct', id: w.id }, { k: 'ct', id: w.id }); });
    (state.purchases || []).forEach(function (pu) {
      if (pu.payableId) return;
      var t = purchaseTotal(pu);
      if (pu.paidFrom === 'pessoal') add(pu.date, 'suprimento', 'Suprimento · compra paga do bolso', t, null, null, { k: 'pu', id: pu.id });
      var sp = (state.suppliers || []).filter(function (q) { return q.id === pu.supplierId; })[0];
      add(pu.date, 'compra', 'Compra' + (sp ? ' · ' + sp.name : ''), -t, pu.method, pu.paidFrom === 'pessoal' ? null : { t: 'pu', id: pu.id }, { k: 'pu', id: pu.id });
    });
    (state.payables || []).forEach(function (b) {
      (b.pays || []).forEach(function (x, i) {
        if (x.from === 'pessoal') add(x.date, 'suprimento', 'Suprimento · conta paga do bolso', x.amount, null, null, { k: b.purchaseId ? 'pu' : 'bp', id: b.purchaseId || b.id });
        add(x.date, b.purchaseId ? 'compra' : 'conta', (b.purchaseId ? 'Compra a prazo' : 'Conta') + (b.desc ? ' · ' + b.desc : ''), -x.amount, x.method, x.from === 'pessoal' ? null : { t: 'bp', id: b.id, i: i }, { k: b.purchaseId ? 'pu' : 'bp', id: b.purchaseId || b.id });
      });
    });
    (state.expenses || []).forEach(function (x) {
      if (x.from === 'pessoal') add(x.date, 'suprimento', 'Suprimento · despesa paga do bolso', x.amount, null, null, { k: 'ex', id: x.id });
      add(x.date, 'despesa', 'Despesa' + (x.desc || x.note ? ' · ' + (x.desc || x.note) : ''), -x.amount, x.method, x.from === 'pessoal' ? null : { t: 'ex', id: x.id }, { k: 'ex', id: x.id });
    });
    (state.withdrawals || []).forEach(function (w) { add(w.date, 'retirada', 'Retirada' + (w.note ? ' · ' + w.note : ''), -w.amount, w.method, { t: 'wd', id: w.id }, { k: 'wd', id: w.id }); });
    (state.cashFixes || []).forEach(function (x) {
      add(x.date, 'acerto', 'Acerto de caixa · ' + methodName(x.method === 'outro' ? '' : x.method) + (x.note ? ' · ' + x.note : ''), x.delta, null, null, { k: 'fix', id: x.id });
      rows[rows.length - 1].method = METHODS[x.method] ? x.method : '';
    });
    (state.transfers || []).forEach(function (x) {
      add(x.date, 'deposito', 'Depósito · dinheiro → Pix' + (x.note ? ' · ' + x.note : ''), -x.amount, null, null, { k: 'tr', id: x.id }); rows[rows.length - 1].method = 'dinheiro';
      add(x.date, 'deposito', 'Depósito · dinheiro → Pix' + (x.note ? ' · ' + x.note : ''), x.amount, null, null, { k: 'tr', id: x.id }); rows[rows.length - 1].method = 'pix';
    });
    // na mesma data: entradas antes das saídas, para o saldo nunca parecer negativo à toa
    rows.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (b.amount > 0) - (a.amount > 0) || a.seq - b.seq; });
    var bal = 0;
    rows.forEach(function (r) { bal = round2(bal + r.amount); r.balance = bal; });
    return { rows: rows, balance: bal };
  }

  /* Prévia/registro do acerto do caixa. informed = { pix: valor, dinheiro: valor } (o que existe de verdade).
     O que estava em "sem forma informada" é zerado junto, para o total ficar igual ao informado. */
  function planCashFix(state, informed, hoje) {
    var cur = cashByMethod(state, hoje), rows = [];
    ['dinheiro', 'pix'].forEach(function (m) {
      var v = informed && informed[m]; if (v == null || isNaN(v)) return;
      rows.push({ method: m, before: cur[m].balance, informed: round2(v), delta: round2(round2(v) - cur[m].balance) });
    });
    if (rows.length && Math.abs(cur.outro.balance) >= 0.005) rows.push({ method: 'outro', before: cur.outro.balance, informed: 0, delta: round2(-cur.outro.balance) });
    return rows;
  }
  function applyCashFix(state, informed, date, note, hoje) {
    var plan = planCashFix(state, informed, hoje), made = [];
    state.cashFixes = state.cashFixes || [];
    plan.forEach(function (r) {
      if (Math.abs(r.delta) < 0.005) return;
      var x = { id: uid(), date: validISO(date) ? date : today(), method: r.method, delta: r.delta, before: r.before, informed: r.informed, note: String(note || '').trim().slice(0, 120) };
      state.cashFixes.push(x); made.push(x);
    });
    return made;
  }
  /* depósito: tira do dinheiro e coloca no Pix (o total em caixa não muda). Retorna { error } ou { transfer } */
  function depositCash(state, amount, date, hoje) {
    amount = round2(amount);
    if (!(amount > 0)) return { error: 'Informe o valor depositado.' };
    var din = cashByMethod(state, hoje).dinheiro.balance;
    if (amount > din + 0.004) return { error: 'Você só tem ' + money(din) + ' em dinheiro no sistema. Se o valor real é outro, use "Acertar o caixa" primeiro.' };
    var x = { id: uid(), date: validISO(date) ? date : today(), amount: amount, note: '' };
    (state.transfers = state.transfers || []).push(x);
    return { transfer: x };
  }
  /* define Pix/dinheiro num lançamento do caixa (ref vem de cashLedger). Retorna true se alterou. */
  function setMethod(state, ref, method) {
    if (!ref || !METHODS[method]) return false;
    var o = null;
    if (ref.t === 'pay') { var s = byId(state.sales, ref.sale), p = s && (s.parcels || []).filter(function (q) { return q.id === ref.parcel; })[0]; o = p && p.pays && p.pays[ref.i]; }
    else if (ref.t === 'ct') o = byId(state.contributions, ref.id);
    else if (ref.t === 'pu') o = byId(state.purchases, ref.id);
    else if (ref.t === 'bp') { var b = byId(state.payables, ref.id); o = b && b.pays && b.pays[ref.i]; }
    else if (ref.t === 'ex') o = byId(state.expenses, ref.id);
    else if (ref.t === 'wd') o = byId(state.withdrawals, ref.id);
    if (!o) return false; o.method = method; return true;
  }

  /* despesas no período: total, por categoria, e quanto saiu do caixa */
  function expensesSummary(state, from, to) {
    from = from || '0000-01-01'; to = to || '9999-12-31';
    var tot = 0, caixa = 0, n = 0, by = {};
    (state.expenses || []).forEach(function (x) {
      if (x.date < from || x.date > to) return;
      tot += x.amount; n++; if (x.from !== 'pessoal') caixa += x.amount; by[x.cat] = (by[x.cat] || 0) + x.amount;
    });
    var cats = Object.keys(by).map(function (k) { return { cat: k, amount: round2(by[k]) }; }).sort(function (a, b) { return b.amount - a.amount; });
    return { total: round2(tot), caixa: round2(caixa), count: n, byCat: cats };
  }
  /* Dinheiro do dono no negócio: aportes + compras e contas pagas do bolso, comparado com o que ele já retirou. */
  function ownerCapital(state) {
    var ap = 0, buy = 0, buyN = 0, bills = 0, wd = 0, ex = 0;
    (state.expenses || []).forEach(function (x) { if (x.from === 'pessoal') ex += x.amount; });
    (state.contributions || []).forEach(function (w) { ap += w.amount; });
    (state.purchases || []).forEach(function (pu) { if (!pu.payableId && pu.paidFrom === 'pessoal') { buy += purchaseTotal(pu); buyN++; } });
    (state.payables || []).forEach(function (b) { (b.pays || []).forEach(function (x) { if (x.from === 'pessoal') bills += x.amount; }); });
    (state.withdrawals || []).forEach(function (w) { wd += w.amount; });
    var total = round2(ap + buy + bills + ex);
    return { contributions: round2(ap), purchases: round2(buy), purchasesCount: buyN, bills: round2(bills), expenses: round2(ex), total: total, withdrawn: round2(wd), toRecover: round2(Math.max(0, total - wd)), extra: round2(Math.max(0, wd - total)) };
  }

  function monthlyFlow(state) {
    var m = {};
    function get(k) { return m[k] || (m[k] = { key: k, purchases: 0, inflow: 0 }); }
    (state.purchases || []).forEach(function (pu) {
      var t = (pu.items || []).reduce(function (a, it) { return a + num(it.total); }, 0);
      get(monthKey(pu.date)).purchases += t;
    });
    allParcels(state).forEach(function (r) { get(monthKey(r.parcel.due)).inflow += num(r.parcel.amount); });
    var rows = Object.keys(m).sort().map(function (k) { return m[k]; });
    var acc = 0;
    rows.forEach(function (r) { r.purchases = round2(r.purchases); r.inflow = round2(r.inflow); acc = round2(acc + r.inflow - r.purchases); r.balance = acc; });
    return rows;
  }

  /* retorno do investimento (regime de caixa): o que o dono colocou, o que girou e o resultado real até agora.
     Resultado = caixa + estoque a custo + parcelas a receber - contas a pagar + o que já retirou - o que investiu do bolso. */
  function investmentReturn(state, hoje) {
    hoje = hoje || today();
    var oc = ownerCapital(state), cf = cashflow(state, null, null, hoje), ps = payablesSummary(state, hoje), d = derive(state), ca = cash(state), stock = 0;
    (state.products || []).forEach(function (p) { var uc = unitCost(state, p.id); if (uc != null) stock += Math.max(0, d.stock[p.id]) * uc; });
    stock = round2(stock);
    var caixa = cf.balance, aReceber = ca.open, aPagar = ps.open;
    var result = round2(caixa + stock + aReceber - aPagar + oc.withdrawn - oc.total);
    // mês a mês, em dinheiro
    var keys = {}, cur = monthKey(hoje);
    function mark(dt) { if (dt) keys[monthKey(dt)] = 1; }
    keys[cur] = 1;
    (state.purchases || []).forEach(function (x) { mark(x.date); });
    (state.contributions || []).forEach(function (x) { mark(x.date); });
    (state.withdrawals || []).forEach(function (x) { mark(x.date); });
    allParcels(state).forEach(function (r) { mark(r.parcel.due); paysOf(r.sale, r.parcel, hoje).forEach(function (x) { mark(x.date); }); });
    // por vencimento: cada parcela leva a sua fatia de custo e de lucro da venda
    var due = {};
    allParcels(state).forEach(function (r) {
      var k = monthKey(r.parcel.due), tot = saleTotal(r.sale), ratio = tot > 0 ? saleProfit(r.sale) / tot : 0, amt = num(r.parcel.amount), got = recebido(r.parcel), ab = aberto(r.parcel);
      var o = due[k] || (due[k] = { due: 0, got: 0, open: 0, late: 0, profitDue: 0, profitGot: 0 });
      o.due += amt; o.got += got; o.open += ab; if (ab > 0.004 && r.parcel.due < hoje) o.late += ab; o.profitDue += amt * ratio; o.profitGot += got * ratio;
    });
    var months = Object.keys(keys).sort().map(function (k) {
      var from = k + '-01', to = monthEnd(k), f = cashflow(state, from, to, hoje), bought = 0, own = f.contributed;
      (state.purchases || []).forEach(function (pu) {
        if (pu.date < from || pu.date > to) return;
        bought += purchaseTotal(pu); if (!pu.payableId && pu.paidFrom === 'pessoal') own += purchaseTotal(pu);
      });
      (state.payables || []).forEach(function (b) { (b.pays || []).forEach(function (x) { if (x.from === 'pessoal' && x.date >= from && x.date <= to) own += x.amount; }); });
      var dd = due[k] || { due: 0, got: 0, open: 0, late: 0, profitDue: 0, profitGot: 0 };
      return { key: k, received: f.received, bought: round2(bought), ownerIn: round2(own), withdrawn: f.withdrawn, net: round2(f.received - bought),
        due: round2(dd.due), gotDue: round2(dd.got), open: round2(dd.open), late: round2(dd.late), profitDue: round2(dd.profitDue), profitGot: round2(dd.profitGot) };
    });
    return { invested: oc.total, contributions: oc.contributions, ownerPurchases: oc.purchases, ownerBills: oc.bills, ownerExpenses: oc.expenses, withdrawn: oc.withdrawn, toRecover: oc.toRecover,
      received: cf.received, reinvested: cf.reinvested, caixa: caixa, unfunded: round2(Math.max(0, -caixa)), stock: stock, aReceber: aReceber, aPagar: aPagar, result: result, months: months, current: cur };
  }

  function nextParcels(state, n) {
    var rows = allParcels(state).filter(function (r) { return isOpen(r.parcel); });
    rows.sort(function (a, b) { return a.parcel.due < b.parcel.due ? -1 : a.parcel.due > b.parcel.due ? 1 : 0; });
    return rows.slice(0, n || 6);
  }

  function alerts(state, d, hoje) {
    d = d || derive(state);
    var out = { urgent: null, near: null, late: null, soon: null };
    var min = num(state.settings.minCover);
    var st = d.groups.length ? statusOf(d.total, state.settings) : 'ok';
    if (st === 'urgent') {
      out.urgent = { total: d.total, min: min, items: d.groups.filter(function (g) { return g.cov < min; }).map(function (g) { return { name: g.name, cov: Math.max(0, g.cov) }; }) };
    } else if (st === 'near') out.near = { total: d.total, min: min };
    var l = lateSummary(state, hoje);
    if (l.count > 0) out.late = l;
    var nd = num(state.settings.notifyDays);
    if (nd > 0) { var so = dueSoon(state, hoje, nd); if (so.length) out.soon = { count: so.length, sum: round2(so.reduce(function (a, r) { return a + aberto(r.parcel); }, 0)), days: nd, first: so[0].parcel.due }; }
    return out;
  }

  /* ---------- exclusões ---------- */
  function canDeleteCustomer(state, id) { return !state.sales.some(function (s) { return s.customerId === id; }); }
  function productUsed(state, id) {
    return state.purchases.some(function (p) { return p.items.some(function (i) { return i.pid === id; }); }) ||
      state.sales.some(function (s) { return s.items && s.items[id] != null; }) ||
      state.adjustments.some(function (a) { return a.pid === id; });
  }
  function supplierUsed(state, id) { return state.purchases.some(function (p) { return p.supplierId === id; }); }



  /* CPF/CNPJ: valida dígitos verificadores e formata. Retorna {ok, kind, text} */
  function parseDoc(raw) {
    var d = String(raw || '').replace(/\D/g, '');
    function dv(base, w) { var s = 0; for (var i = 0; i < w.length; i++) s += Number(base[i]) * w[i]; var r = s % 11; return r < 2 ? 0 : 11 - r; }
    if (d.length === 11 && !/^(\d)\1+$/.test(d)) {
      var a = dv(d, [10, 9, 8, 7, 6, 5, 4, 3, 2]), b = dv(d, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
      if (a === Number(d[9]) && b === Number(d[10])) return { ok: true, kind: 'CPF', text: d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') };
    } else if (d.length === 14 && !/^(\d)\1+$/.test(d)) {
      var c = dv(d, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]), f = dv(d, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
      if (c === Number(d[12]) && f === Number(d[13])) return { ok: true, kind: 'CNPJ', text: d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5') };
    }
    return { ok: false, kind: '', text: '' };
  }


  /* ---------- editar venda já lançada ---------- */
  /* refaz as parcelas ainda não recebidas: term '30-60' | '30'. Mantém as que já têm recebimento. */
  function replanOpen(parcels, total, date, term) {
    var keep = parcels.filter(function (p) { return recebido(p) > 0.004; }).map(function (p) { return { id: p.id, amount: round2(num(p.amount)), due: p.due, kind: p.kind }; });
    var rest = round2(total - keep.reduce(function (a, p) { return a + p.amount; }, 0)), out = keep.slice();
    if (rest > 0.004) {
      if (term === '30-60') {
        var p1 = Math.floor(rest * 100 / 2 + 1e-9) / 100;
        out.push({ id: null, amount: p1, due: addDays(date, 30) }); out.push({ id: null, amount: round2(rest - p1), due: addDays(date, 60) });
      } else out.push({ id: null, amount: rest, due: addDays(date, 30) });
    }
    return out;
  }
  /* troca os produtos de uma venda já feita (ex.: esqueceu de trocar a marca do café); confere o estoque sem contar a própria venda */
  function changeSaleItems(state, saleId, items) {
    var s = byId(state.sales, saleId); if (!s) return { errors: ['Venda não encontrada.'] };
    var clean = {};
    Object.keys(items || {}).forEach(function (pid) { if (byId(state.products, pid) && num(items[pid]) > 0) clean[pid] = num(items[pid]); });
    if (!Object.keys(clean).length) return { errors: ['A cesta precisa ter ao menos um item.'] };
    var rest = state.sales.filter(function (x) { return x.id !== s.id; });
    var chk = checkSale(Object.assign({}, state, { sales: rest }), s.qty, clean), counted = saleCounted(state, s.id);
    var cerr = counted ? chk.errors.filter(function (m) { return m.indexOf('insuficiente') < 0; }) : chk.errors;
    if (cerr.length) return { errors: cerr };
    s.items = clean; s.mods = diffMods(state, clean); s.costSnap = round2(basketCost(state, clean).cost);
    return { errors: [], sale: s };
  }

  function editSale(state, saleId, inp) {
    var s = byId(state.sales, saleId); if (!s) return { errors: ['Venda não encontrada.'] };
    var errs = [], qty = inp.qty, price = inp.price;
    if (!validISO(inp.date)) errs.push('Informe a data da venda.');
    if (!(qty >= 1) || Math.floor(qty) !== qty) errs.push('Informe um número inteiro de cestas (mínimo 1).');
    if (!(price >= 0) || isNaN(price)) errs.push('Informe o preço por cesta.');
    if (!byId(state.customers, inp.customerId)) errs.push('Escolha o cliente.');
    var list = inp.parcels || [];
    if (!list.length) errs.push('A venda precisa de pelo menos uma parcela.');
    var total = round2(qty * price), sum = 0, seen = {};
    list.forEach(function (x, i) {
      var amt = round2(x.amount);
      if (!(amt > 0.004)) errs.push('Parcela ' + (i + 1) + ': informe um valor maior que zero.');
      if (!validISO(x.due)) errs.push('Parcela ' + (i + 1) + ': informe o vencimento.');
      sum += amt;
      var old = x.id ? byId(s.parcels, x.id) : null;
      if (old) { seen[old.id] = 1; if (amt < recebido(old) - 0.004) errs.push('Parcela ' + (i + 1) + ': já recebeu ' + money(recebido(old)) + ', então o valor não pode ser menor.'); }
    });
    s.parcels.forEach(function (p) { if (!seen[p.id] && recebido(p) > 0.004) errs.push('Não dá para remover uma parcela que já recebeu ' + money(recebido(p)) + '. Desfaça o recebimento antes.'); });
    if (!errs.length && Math.abs(round2(sum) - total) > 0.004) errs.push('As parcelas somam ' + money(sum) + ', mas a venda vale ' + money(total) + '.');
    if (!errs.length && qty !== s.qty && !saleCounted(state, s.id)) {
      var rest = state.sales.filter(function (x) { return x.id !== s.id; });
      var chk = checkSale(Object.assign({}, state, { sales: rest }), qty, s.items || {});
      if (chk.errors.length) errs = chk.errors.filter(function (m) { return m.indexOf('insuficiente') >= 0; });
    }
    if (errs.length) return { errors: errs };
    s.date = inp.date; s.customerId = inp.customerId; s.qty = qty; s.price = round2(price);
    s.parcels = list.map(function (x) {
      var amt = round2(x.amount), old = x.id ? byId(s.parcels, x.id) : null;
      if (!old) return { id: uid(), due: x.due, amount: amt, paid: false, received: 0 };
      var got = recebido(old); old.pays = old.pays || [];
      old.amount = amt; old.due = x.due; old.received = got; old.paid = got >= amt - 0.004;
      if (old.paid) old.received = amt;
      return old;
    });
    return { errors: [], sale: s };
  }


  /* ---------- comprovante em PDF (sem bibliotecas, fonte padrão Helvetica) ---------- */
  var HW = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  var HB = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
  function pdfAscii(t) {
    return String(t == null ? '' : t).replace(/→/g, '->').replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  }
  function pdfWidth(t, bold, size) {
    var w = 0, tbl = bold ? HB : HW;
    pdfAscii(t).split('').forEach(function (ch) {
      var base = ch.normalize('NFD').charAt(0), c = base.charCodeAt(0);
      if (ch === '×') w += 584; else if (ch === '·') w += 278; else if (ch === 'º' || ch === 'ª') w += 365;
      else w += c >= 32 && c <= 126 ? tbl[c - 32] : 556;
    });
    return w * size / 1000;
  }
  function pdfEsc(t) {
    var out = '';
    pdfAscii(t).split('').forEach(function (ch) {
      var c = ch.charCodeAt(0);
      if (c > 255) ch = '?';
      out += ch === '(' || ch === ')' || ch === '\\' ? '\\' + ch : ch;
    });
    return out;
  }
  function receiptTitle(r) { return r.kind === 'venda' ? 'Comprovante de Venda' : 'Comprovante de Baixa'; }
  /* texto curto que acompanha o PDF: só o título e o número */
  function receiptLabel(r) { return receiptTitle(r) + ' nº ' + r.number; }
  function receiptRows(r, biz) {
    var rows = [];
    function add(k, a, b, c, d) { rows.push({ k: k, a: a, b: b, c: c, d: d }); }
    biz = biz || {};
    if (biz.name) add('biz', biz.name);
    if (biz.doc) add('cn', biz.doc);
    if (biz.address) add('cn', biz.address);
    var ct = [biz.phone, biz.email].filter(Boolean).join(' · '); if (ct) add('cn', ct);
    add('title', receiptTitle(r));
    add('meta', 'Nº ' + r.number, fdate(r.date));
    add('sep'); add('lab', 'Cliente'); add('val', r.customer.name); if (r.customer.phone) add('lab', r.customer.phone);
    add('sep');
    if (r.kind === 'venda') {
      add('lr', fnum(r.qty) + ' ' + (r.qty === 1 ? 'cesta' : 'cestas') + ' × ' + money(r.price), money(r.total), '', true);
      if (r.items && r.items.length) { add('lab', r.qty === 1 ? 'Itens da cesta' : 'Itens de cada cesta'); r.items.forEach(function (i) { add('lr', i.name, fnum(i.qty) + (i.unit ? ' ' + i.unit : '')); }); }
      add('lab', 'Pagamento');
      r.parcels.forEach(function (p) { add('lr', p.label + (p.kind === 'entrada' || p.kind === 'avista' ? '' : ' · vence ' + fdate(p.due)), money(p.amount), p.status); });
      add('sep'); add('lr', 'Recebido', money(r.received), '', true); add('lr', 'A receber', money(r.open), '', true);
    } else {
      r.lines.forEach(function (l) { add('lr', l.parcel + ' · venda de ' + fdate(l.saleDate), money(l.amount), l.method); });
      add('sep'); add('lr', 'Total pago', money(r.total), '', true); add('lr', 'Saldo em aberto do cliente', money(r.balance));
    }
    add('sep'); add('foot', 'Documento sem valor fiscal.');
    return rows;
  }
  /* devolve o PDF como string "binária" (1 caractere = 1 byte) */
  function receiptPdf(r, biz) {
    var W = 420, M = 30, rows = receiptRows(r, biz), HT = { biz: 28, cn: 16, title: 32, meta: 22, sep: 14, lab: 16, val: 22, lr: 22, foot: 30 };
    var H = M * 2; rows.forEach(function (x) { H += HT[x.k] + (x.k === 'lr' && x.c ? 13 : 0); });
    var ops = [], y = M;
    function fit(t, bold, size, w) { t = String(t); while (t.length > 3 && pdfWidth(t, bold, size) > w) t = t.slice(0, -2); return t; }
    function color(rgb) { return rgb[0] + ' ' + rgb[1] + ' ' + rgb[2] + ' rg'; }
    function text(t, x, baseY, size, bold, rgb, align) {
      var w = pdfWidth(t, bold, size), px = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
      ops.push('BT ' + color(rgb) + ' /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + px.toFixed(2) + ' ' + (H - baseY).toFixed(2) + ' Td (' + pdfEsc(t) + ') Tj ET');
    }
    var INK = [0.07, 0.125, 0.1], MUT = [0.36, 0.42, 0.38], OK = [0.08, 0.5, 0.24], BAD = [0.73, 0.11, 0.11], full = W - 2 * M;
    rows.forEach(function (x) {
      var h = HT[x.k];
      if (x.k === 'biz') text(fit(x.a, true, 17, full), W / 2, y + 18, 17, true, INK, 'center');
      else if (x.k === 'cn') text(fit(x.a, false, 10, full), W / 2, y + 11, 10, false, MUT, 'center');
      else if (x.k === 'title') text(x.a, W / 2, y + 21, 15, true, INK, 'center');
      else if (x.k === 'meta') { text(x.a, M, y + 14, 10, false, MUT, 'left'); text(x.b, W - M, y + 14, 10, false, MUT, 'right'); }
      else if (x.k === 'sep') ops.push('0.87 0.9 0.88 RG 0.8 w ' + M + ' ' + (H - y - 7).toFixed(2) + ' m ' + (W - M) + ' ' + (H - y - 7).toFixed(2) + ' l S');
      else if (x.k === 'lab') text(fit(x.a, false, 10, full), M, y + 11, 10, false, MUT, 'left');
      else if (x.k === 'val') text(fit(x.a, true, 14, full), M, y + 15, 14, true, INK, 'left');
      else if (x.k === 'lr') {
        var vw = pdfWidth(x.b, true, 12);
        text(x.b, W - M, y + 15, 12, true, INK, 'right');
        text(fit(x.a, !!x.d, 12, full - vw - 10), M, y + 15, 12, !!x.d, INK, 'left');
        if (x.c) text(x.c, W - M, y + 28, 9.5, true, x.c === 'Recebida' ? OK : x.c === 'Atrasada' ? BAD : MUT, 'right');
      } else if (x.k === 'foot') text(x.a, W / 2, y + 18, 9, false, MUT, 'center');
      y += h + (x.k === 'lr' && x.c ? 13 : 0);
    });
    var stream = ops.join('\n'), objs = [];
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objs[2] = '<< /Type /Pages /Kids [3 0 R] /Count 1 >>';
    objs[3] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H.toFixed(2) + '] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>';
    objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objs[5] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    objs[6] = '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream';
    var out = '%PDF-1.4\n', offs = [];
    for (var i = 1; i <= 6; i++) { offs[i] = out.length; out += i + ' 0 obj\n' + objs[i] + '\nendobj\n'; }
    var xref = out.length;
    out += 'xref\n0 7\n0000000000 65535 f \n';
    for (var j = 1; j <= 6; j++) out += ('0000000000' + offs[j]).slice(-10) + ' 00000 n \n';
    return out + 'trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
  }

  /* PDF da lista de compras (várias páginas, com caixinha para marcar o que já comprou).
     doc = { title, sub, groups: [{ name, total, items: [{ name, qty, how, cost, each }] }], total, withCost } */
  function listPdf(doc, biz) {
    var W = 420, H = 720, M = 28, full = W - 2 * M, INK = [0.07, 0.125, 0.1], MUT = [0.36, 0.42, 0.38];
    var pages = [[]], y = M;
    function ops() { return pages[pages.length - 1]; }
    function color(rgb) { return rgb[0] + ' ' + rgb[1] + ' ' + rgb[2] + ' rg'; }
    function text(t, x, baseY, size, bold, rgb, align) {
      var w = pdfWidth(t, bold, size), px = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
      ops().push('BT ' + color(rgb) + ' /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + px.toFixed(2) + ' ' + (H - baseY).toFixed(2) + ' Td (' + pdfEsc(t) + ') Tj ET');
    }
    function fit(t, bold, size, w) { t = String(t); while (t.length > 3 && pdfWidth(t, bold, size) > w) t = t.slice(0, -2); return t; }
    function line(yy) { ops().push('0.87 0.9 0.88 RG 0.8 w ' + M + ' ' + (H - yy).toFixed(2) + ' m ' + (W - M) + ' ' + (H - yy).toFixed(2) + ' l S'); }
    function need(h) { if (y + h > H - M - 14) { pages.push([]); y = M; } }
    if (biz && biz.name) { text(fit(biz.name, true, 11, full), M, y + 9, 11, true, MUT, 'left'); y += 18; }
    text(fit(doc.title, true, 17, full), M, y + 17, 17, true, INK, 'left'); y += 26;
    if (doc.sub) { text(fit(doc.sub, false, 10, full), M, y + 10, 10, false, MUT, 'left'); y += 18; }
    line(y + 2); y += 14;
    if (!doc.groups.length) { text('Nada a comprar.', M, y + 12, 12, false, INK, 'left'); y += 20; }
    doc.groups.forEach(function (g) {
      need(46); y += 6;
      var tw = doc.withCost ? pdfWidth(g.totalText || '', true, 11) : 0;
      text(fit(g.name, true, 12, full - tw - 10), M, y + 12, 12, true, INK, 'left');
      if (doc.withCost) text(g.totalText || '', W - M, y + 12, 11, true, INK, 'right');
      y += 20; line(y - 3); y += 4;
      g.items.forEach(function (it) {
        var h = it.how || it.each ? 34 : 22; need(h);
        ops().push('0.45 0.5 0.47 RG 0.9 w ' + M + ' ' + (H - y - 13).toFixed(2) + ' 11 11 re S');
        var cw = doc.withCost && it.costText ? pdfWidth(it.costText, true, 11) : 0, qw = pdfWidth(it.qty, true, 11);
        text(it.qty, W - M - (cw ? cw + 12 : 0), y + 11, 11, true, INK, 'right');
        text(fit(it.name, true, 11, full - 20 - qw - (cw ? cw + 12 : 0) - 10), M + 19, y + 11, 11, true, INK, 'left');
        if (cw) text(it.costText, W - M, y + 11, 11, true, INK, 'right');
        var sub = [it.how, it.each].filter(Boolean).join(' · ');
        if (sub) text(fit(sub, false, 9, full - 19), M + 19, y + 23, 9, false, MUT, 'left');
        y += h;
      });
      y += 4;
    });
    if (doc.withCost && doc.groups.length) { need(34); line(y + 4); y += 10; text('Total estimado', M, y + 14, 12, true, INK, 'left'); text(doc.totalText || '', W - M, y + 14, 12, true, INK, 'right'); y += 24; }
    pages.forEach(function (pg, i) { pg.push('BT ' + color(MUT) + ' /F1 8 Tf ' + (W / 2 - 24).toFixed(2) + ' ' + (M / 2).toFixed(2) + ' Td (' + pdfEsc('Página ' + (i + 1) + ' de ' + pages.length) + ') Tj ET'); });
    var objs = [], n = pages.length;
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objs[2] = '<< /Type /Pages /Kids [' + pages.map(function (_, i) { return (5 + i * 2) + ' 0 R'; }).join(' ') + '] /Count ' + n + ' >>';
    objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    pages.forEach(function (pg, i) {
      var st = pg.join('\n');
      objs[5 + i * 2] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (6 + i * 2) + ' 0 R >>';
      objs[6 + i * 2] = '<< /Length ' + st.length + ' >>\nstream\n' + st + '\nendstream';
    });
    var out = '%PDF-1.4\n', offs = [], total = 4 + n * 2;
    for (var k = 1; k <= total; k++) { offs[k] = out.length; out += k + ' 0 obj\n' + objs[k] + '\nendobj\n'; }
    var xref = out.length; out += 'xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n';
    for (var j = 1; j <= total; j++) out += ('0000000000' + offs[j]).slice(-10) + ' 00000 n \n';
    return out + 'trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
  }

  /* ---------- comprovantes ---------- */
  function shortId(id) { return String(id || '').slice(-4).toUpperCase(); }
  function parcelLabels(sale) {
    var out = {}, reg = (sale.parcels || []).filter(function (p) { return p.kind !== 'entrada' && p.kind !== 'avista'; })
      .sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; });
    (sale.parcels || []).forEach(function (p) { if (p.kind === 'entrada') out[p.id] = 'Entrada'; else if (p.kind === 'avista') out[p.id] = 'À vista'; });
    reg.forEach(function (p, i) { out[p.id] = reg.length > 1 ? 'Parcela ' + (i + 1) + '/' + reg.length : 'Parcela única'; });
    return out;
  }
  function saleReceipt(state, saleId, hoje) {
    var s = byId(state.sales, saleId); if (!s) return null;
    hoje = hoje || today();
    var c = byId(state.customers, s.customerId) || {}, lab = parcelLabels(s), got = 0, open = 0;
    var parcels = (s.parcels || []).slice().sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; }).map(function (p) {
      var r = recebido(p), a = aberto(p); got += r; open += a;
      return { label: lab[p.id], kind: p.kind, due: p.due, amount: round2(num(p.amount)), received: round2(r), open: round2(a),
        status: !isOpen(p) ? 'Recebida' : r > 0.004 ? 'Parcial' : isOverdue(p, hoje) ? 'Atrasada' : 'A receber' };
    });
    return {
      kind: 'venda', number: 'V' + String(s.date).replace(/-/g, '') + '-' + shortId(s.id), date: s.date, issued: hoje,
      customer: { name: c.name || 'Cliente', phone: c.phone || '', address: c.address || '' },
      qty: num(s.qty), price: num(s.price), total: saleTotal(s), received: round2(got), open: round2(open),
      mods: (s.mods || []).map(function (m) { var p = byId(state.products, m.pid); return { name: p ? p.name : 'Item', from: num(m.de), to: num(m.para), unit: p ? p.unit : '' }; }),
      items: Object.keys(s.items || {}).filter(function (k) { return num(s.items[k]) > 0; }).map(function (k) { var p = byId(state.products, k); return { name: p ? p.name : 'Item', qty: num(s.items[k]), unit: p ? p.unit : '' }; })
        .sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; }),
      parcels: parcels
    };
  }
  /* entries: [{saleId, parcelId, amount, method, date}] -> comprovante de baixa (pagamento recebido) */
  function baixaReceipt(state, entries, hoje) {
    hoje = hoje || today();
    var lines = [], total = 0, byM = {}, cid = null, date = null, key = '';
    (entries || []).forEach(function (e) {
      var s = byId(state.sales, e.saleId), p = s && byId(s.parcels, e.parcelId); if (!p) return;
      if (!cid) { cid = s.customerId; date = e.date; key = e.parcelId; }
      var amt = round2(num(e.amount)); total += amt;
      var mn = METHODS[e.method] || 'Sem forma informada'; byM[mn] = round2((byM[mn] || 0) + amt);
      lines.push({ saleDate: s.date, parcel: parcelLabels(s)[p.id], due: p.due, amount: amt, method: METHODS[e.method] || '', remaining: aberto(p) });
    });
    if (!lines.length) return null;
    var c = byId(state.customers, cid) || {};
    return {
      kind: 'baixa', number: 'B' + String(date).replace(/-/g, '') + '-' + shortId(key), date: date, issued: hoje,
      customer: { name: c.name || 'Cliente', phone: c.phone || '', address: c.address || '' },
      total: round2(total), lines: lines, methods: Object.keys(byM).map(function (k) { return { name: k, amount: byM[k] }; }),
      balance: customerBalance(state, cid, hoje).open
    };
  }
  function receiptText(r, biz) {
    biz = biz || {};
    var o = [];
    if (biz.name) o.push('*' + biz.name + '*');
    if (biz.doc) o.push(biz.doc);
    if (biz.address) o.push(biz.address);
    o.push('*' + receiptTitle(r) + '* nº ' + r.number);
    o.push('Cliente: ' + r.customer.name);
    if (r.kind === 'venda') {
      o.push('Data: ' + fdate(r.date));
      o.push(fnum(r.qty) + ' ' + (r.qty === 1 ? 'cesta' : 'cestas') + ' × ' + money(r.price) + ' = *' + money(r.total) + '*');
      if (r.items && r.items.length) { o.push(''); o.push('*' + (r.qty === 1 ? 'Itens da cesta' : 'Itens de cada cesta') + ':*'); r.items.forEach(function (i) { o.push('• ' + i.name + ': ' + fnum(i.qty) + (i.unit ? ' ' + i.unit : '')); }); }
      o.push('');
      r.parcels.forEach(function (p) { o.push('• ' + p.label + (p.kind === 'entrada' || p.kind === 'avista' ? '' : ' (vence ' + fdate(p.due) + ')') + ': ' + money(p.amount) + ' — ' + p.status); });
      o.push('');
      o.push('Recebido: ' + money(r.received) + ' | Falta: ' + money(r.open));
    } else {
      o.push('Data do pagamento: ' + fdate(r.date));
      r.lines.forEach(function (l) { o.push('• ' + l.parcel + ' da venda de ' + fdate(l.saleDate) + ': ' + money(l.amount) + (l.method ? ' (' + l.method + ')' : '')); });
      o.push('Total pago: *' + money(r.total) + '*');
      o.push('Saldo em aberto: ' + money(r.balance));
    }
    var ct = [biz.phone, biz.email].filter(Boolean).join(' · '); if (ct) o.push('Contato: ' + ct);
    o.push('_Documento sem valor fiscal._');
    return o.join('\n');
  }

  var api = {
    TZ: TZ, EPS: EPS, DEFAULT_SETTINGS: DEFAULT_SETTINGS, TERMS: TERMS, CATS: CATS,
    num: num, round2: round2, r3: r3, uid: uid, today: today, addDays: addDays, daysBetween: daysBetween, validISO: validISO,
    money: money, fnum: fnum, fdate: fdate, fmonth: fmonth, monthKey: monthKey, parseNum: parseNum,
    defaultProducts: defaultProducts, newState: newState, byId: byId, migrate: migrate,
    derive: derive, statusOf: statusOf, dashboard: dashboard, periodRange: periodRange, variation: variation, monthAdd: monthAdd, unitCost: unitCost, priceHistory: priceHistory, priceBoard: priceBoard, knownPlaces: knownPlaces, normText: normText, defaultItems: defaultItems, basketCost: basketCost, setPayDate: setPayDate, planner: planner, planDefaults: planDefaults, PLAN_TERMS: PLAN_TERMS, setDue: setDue, swapAdvice: swapAdvice, receiptsMetrics: receiptsMetrics,
    replenish: replenish, lastSupplier: lastSupplier,
    recebido: recebido, aberto: aberto, isOpen: isOpen, isOverdue: isOverdue, allParcels: allParcels,
    customerBalance: customerBalance, riceBroken: riceBroken, restoreRice: restoreRice, rehomeRice: rehomeRice, lateSummary: lateSummary, receiveForCustomer: receiveForCustomer, depositCash: depositCash, nextPayDay: nextPayDay, rescheduleToPayDay: rescheduleToPayDay, planCashFix: planCashFix, applyCashFix: applyCashFix, tidyOnce: tidyOnce, brandLabel: brandLabel, fixedProduct: fixedProduct, FIXED_GROUPS: FIXED_GROUPS, planReceive: planReceive, receiveOrder: receiveOrder,
    receiveParcel: receiveParcel, billPaid: billPaid, billOpen: billOpen, billIsOpen: billIsOpen, payBill: payBill, payBillSplit: payBillSplit, undoBill: undoBill, billStatus: billStatus, payablesSummary: payablesSummary, cashflow: cashflow, cashLedger: cashLedger, cashByMethod: cashByMethod, setMethod: setMethod, ownerCapital: ownerCapital, expensesSummary: expensesSummary, EXPENSE_CATS: EXPENSE_CATS, purchaseTotal: purchaseTotal, shoppingPlan: shoppingPlan, paysOf: paysOf, splitPay: splitPay, methodName: methodName, METHODS: METHODS, undoParcel: undoParcel, parcelStatus: parcelStatus, buildParcels: buildParcels,
    isRice: isRice, GROUPS: GROUPS, groupMembers: groupMembers, groupReq: groupReq, groupKeys: groupKeys, groupTotal: groupTotal, groupUnit: groupUnit, detectGroup: detectGroup, setGroupMode: setGroupMode, buildSaleItems: buildSaleItems, diffMods: diffMods, checkSale: checkSale, makeSale: makeSale,
    saleTotal: saleTotal, saleProfit: saleProfit, cash: cash, monthlyFlow: monthlyFlow, nextParcels: nextParcels,
    receiptPdf: receiptPdf, listPdf: listPdf, receiptTitle: receiptTitle, receiptLabel: receiptLabel, receiptRows: receiptRows, parseDoc: parseDoc, editSale: editSale, changeSaleItems: changeSaleItems, investmentReturn: investmentReturn, dueSoon: dueSoon, chargeAllText: chargeAllText, chargeText: chargeText, DEFAULT_CHARGE_MSG: DEFAULT_CHARGE_MSG, saveCount: saveCount, saleCounted: saleCounted, baselines: baselines, STANDARD: STANDARD, planStandard: planStandard, variantSets: variantSets, recomposePlan: recomposePlan, applyRecompose: applyRecompose, setPrefNote: setPrefNote, applyStandard: applyStandard, replanOpen: replanOpen, saleReceipt: saleReceipt, baixaReceipt: baixaReceipt, receiptText: receiptText, parcelLabels: parcelLabels,
    alerts: alerts, canDeleteCustomer: canDeleteCustomer, productUsed: productUsed, supplierUsed: supplierUsed
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
