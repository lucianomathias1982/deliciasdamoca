(function () {
  "use strict";
  const C = window.CONFIG;
  const col = C.colecao;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const brl = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const parseData = (iso) => { const [a, m, d] = iso.split("-").map(Number); return new Date(a, m - 1, d); };
  const fmtData = (d, opts = { day: "2-digit", month: "long" }) => d.toLocaleDateString("pt-BR", opts);
  const sabor = (id) => col.sabores.find((s) => s.id === id);

  /* ---------- Links de WhatsApp e e-mail ---------- */
  const linkZap = (msg) => `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(msg)}`;
  const linkMail = (assunto, corpo = "") =>
    `mailto:${C.email}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo)}`;
  function ligarContatos(raiz = document) {
    $$("[data-zap]", raiz).forEach((a) => {
      a.href = linkZap(a.dataset.zap);
      a.target = "_blank";
      a.rel = "noopener";
    });
    $$("[data-mail]", raiz).forEach((a) => { a.href = linkMail(a.dataset.mail); });
  }
  $$("[data-email]").forEach((el) => (el.textContent = C.email));
  $$("[data-cidade]").forEach((el) => (el.textContent = C.cidade));
  $$("[data-ano]").forEach((el) => (el.textContent = hoje.getFullYear()));
  if (C.instagram) {
    // data-insta="botao" e "logo" mantêm o próprio conteúdo; os demais mostram o @
    $$("[data-insta-grupo]").forEach((g) => (g.hidden = false));
    $$("[data-insta]").forEach((a) => {
      a.hidden = false;
      a.href = `https://www.instagram.com/${C.instagram}/`;
      if (!a.dataset.insta) a.textContent = `@${C.instagram} no Instagram`;
      a.target = "_blank";
      a.rel = "noopener";
    });
  }

  /* ---------- Faixa de aviso ---------- */
  if (C.aviso && hoje <= parseData(C.aviso.ate)) {
    $("#aviso").hidden = false;
    $("[data-aviso-texto]").textContent = C.aviso.texto;
    const a = $("[data-aviso-link]");
    a.textContent = C.aviso.link;
    a.dataset.zap = C.aviso.zap;
  }

  /* ---------- Imagens com plano B (emoji) ---------- */
  function imagemOuEmoji(img, emoji) {
    const trocar = () => {
      const ph = document.createElement("div");
      ph.className = "ph";
      ph.setAttribute("role", "img");
      ph.setAttribute("aria-label", img.alt);
      ph.textContent = emoji;
      img.replaceWith(ph);
    };
    img.addEventListener("error", trocar, { once: true });
    if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) trocar();
  }
  $$("img[data-fallback]").forEach((img) => imagemOuEmoji(img, img.dataset.fallback));

  /* ---------- Textos e prazos da coleção ---------- */
  $$("[data-colecao-titulo]").forEach((el) => (el.textContent = col.titulo));
  $$("[data-colecao-chamada]").forEach((el) => (el.textContent = col.chamada));
  $$("[data-colecao-texto]").forEach((el) => (el.textContent = col.texto));

  function textoPrazo(isoLimite, rotulo) {
    const limite = parseData(isoLimite);
    const dias = Math.round((limite - hoje) / 864e5);
    if (dias < 0) return { encerrado: true, texto: `Encomendas ${rotulo} encerradas.` };
    if (dias === 0) return { encerrado: false, texto: `Último dia para encomendar ${rotulo}!` };
    return { encerrado: false, texto: `Encomendas ${rotulo} até ${fmtData(limite)}` };
  }
  const prazoCol = textoPrazo(col.encomendasAte, "de Natal");
  $$("[data-prazo]").forEach((el) => (el.textContent = prazoCol.texto));
  const adv = col.advento;
  const prazoAdv = adv.encomendasAte ? textoPrazo(adv.encomendasAte, "do calendário") : { encerrado: false, texto: "" };

  /* ---------- Sabores ---------- */
  const grade = $("#saboresGrade");
  // ordem: disponíveis, depois "em breve", depois esgotados; os ocultos ficam só no roteiro do Advento
  const peso = (s) => (s.esgotado ? 0 : s.disponivel ? 2 : 1);
  col.sabores.filter((s) => !s.oculto).sort((a, b) => peso(b) - peso(a)).forEach((s) => {
    const el = document.createElement("article");
    const ok = s.disponivel && !s.esgotado;
    el.className = "sabor moldura " + (ok ? "sabor--disponivel" : "sabor--breve");
    const tag = ok ? '<span class="sabor__tag">Disponível para encomendas</span>'
      : `<span class="sabor__tag sabor__tag--breve">${s.esgotado ? "Esgotado" : "Em breve"}</span>`;
    el.innerHTML = `
      ${tag}
      <div class="sabor__img"><img src="${s.img}" alt="${s.nome}" loading="lazy" width="300" height="300"></div>
      <p class="sabor__origem">${s.origem}</p>
      <h3>${s.nome}</h3>
      <p>${s.descricao}</p>`;
    imagemOuEmoji($("img", el), s.emoji);
    grade.appendChild(el);
  });

  /* ---------- Produtos (caixas, advento, saquinhos) ---------- */
  const produtos = [...col.caixas, adv, ...col.saquinhos];
  const prod = (id) => produtos.find((p) => p.id === id);
  const pedido = new Map(); // id -> qtd

  // Um produto fica disponível quando todos os seus sabores estão disponíveis
  // (no saquinho de escolha, basta haver algum dos sabores dele disponível;
  //  sem lista de sabores, a escolha vale entre todos os disponíveis)
  const saborOk = (id) => !!sabor(id).disponivel && !sabor(id).esgotado;
  const saboresDe = (p) => (p.id === adv.id ? [...new Set(Object.values(adv.dias).map((d) => d.sabor))] : p.sabores || []);
  const disponivel = (p) => (p.pronto ? true : p.escolha ? (p.sabores ? p.sabores.some(saborOk) : col.sabores.some((s) => saborOk(s.id))) : saboresDe(p).every(saborOk));
  const meAvise = (p) => `<a class="btn btn--sm btn--linha" data-zap="Olá! Quero ser avisado(a) quando abrirem as encomendas de: ${p.nome} 🎄" href="#">Me avise quando abrir</a>`;
  const meAviseLeva = (p) => `<a class="btn btn--sm btn--linha" data-zap="Olá! Quero ser avisado(a) se abrir uma nova leva de: ${p.nome} 🎄" href="#">Me avise da próxima leva</a>`;
  // Situação do produto: ok (encomenda), reserva (sabores em teste, com sinal), esgotado ou breve
  const situacao = (p) => (p.esgotado ? "esgotado" : disponivel(p) ? "ok" : p.reserva ? "reserva" : "breve");
  const ROTULO = { ok: "Disponível para encomendas", reserva: "Reservas abertas", esgotado: "Esgotado", breve: "Em breve" };
  const ehReserva = (p) => situacao(p) === "reserva";
  const blocoReserva = (p) => `<div class="reserva">${p.reserva.leva ? `<p class="reserva__leva">${p.reserva.leva}</p>` : ""}<p class="reserva__texto">${p.reserva.texto}</p></div>`;
  const avisoReserva = () => `<small class="reserva__aviso">${col.reservaAviso}</small>`;

  function controles(p, encerrado, rotulo = "Adicionar") {
    return `
      <div class="qtd" data-produto="${p.id}">
        <button type="button" data-acao="menos" aria-label="Diminuir ${p.nome}" ${encerrado ? "disabled" : ""}>−</button>
        <output aria-live="polite">0</output>
        <button type="button" data-acao="mais" aria-label="Aumentar ${p.nome}" ${encerrado ? "disabled" : ""}>+</button>
        <button type="button" class="btn btn--sm btn--terracota" data-acao="add" ${encerrado ? "disabled" : ""}>${rotulo}</button>
      </div>`;
  }
  function cartao(p) {
    const el = document.createElement("article");
    el.className = "produto moldura";
    el.dataset.id = p.id;
    const sit = situacao(p);
    const ativo = sit === "ok" || sit === "reserva";
    el.classList.add(ativo ? "produto--disponivel" : "produto--breve", `produto--${sit}`);
    // na reserva os sabores em teste não levam "em breve": o aviso da reserva já cobre a troca
    const chips = (p.sabores || (p.escolha ? col.sabores.filter((s) => !s.oculto && saborOk(s.id)).map((s) => s.id) : []))
      .map((id) => (saborOk(id) || sit === "reserva" ? `<li class="ok">${sabor(id).nome}</li>` : `<li class="breve">${sabor(id).nome} <small>em breve</small></li>`)).join("");
    const acao = {
      ok: () => controles(p, prazoCol.encerrado),
      reserva: () => blocoReserva(p) + controles(p, prazoCol.encerrado, "Reservar") + avisoReserva(),
      esgotado: () => meAviseLeva(p),
      breve: () => meAvise(p),
    }[sit]();
    el.innerHTML = `
      <span class="produto__tag ${ativo ? "" : "produto__tag--breve"}">${ROTULO[sit]}</span>
      <div class="produto__img"><img src="${p.img}" alt="${p.nome}" loading="lazy" width="640" height="480"></div>
      <div class="produto__corpo">
        <h3>${p.nome}</h3>
        <p class="produto__qtd">${p.qtd}${p.destaque ? ` · ${p.destaque}` : ""}</p>
        <p>${p.descricao}</p>
        ${chips ? `<ul class="produto__sabores">${chips}</ul>` : ""}
        ${col.mostrarPrecos && p.preco ? `<p class="produto__preco">${brl(p.preco)}${p.minimo ? ` <small>cada · mín. ${p.minimo}</small>` : ""}</p>` : ""}
        ${acao}
      </div>`;
    imagemOuEmoji($("img", el), p.emoji);
    return el;
  }
  col.caixas.filter((p) => !p.vitrine).forEach((p) => $("#caixasGrade").appendChild(cartao(p)));

  /* ---------- Caixa em destaque (vitrine) ---------- */
  const vit = col.caixas.find((p) => p.vitrine);
  if (vit) {
    const sec = $("#noite-feliz");
    sec.hidden = false;
    const sit = situacao(vit);
    const ativo = sit === "ok" || sit === "reserva";
    const acao = { ok: () => controles(vit, prazoCol.encerrado), reserva: () => blocoReserva(vit) + controles(vit, prazoCol.encerrado, "Reservar") + avisoReserva(), esgotado: () => meAviseLeva(vit), breve: () => meAvise(vit) }[sit]();
    const lista = [vit.qtd + " · " + vit.sabores.length + " sabores", ...(vit.vitrineLista || [])];
    $("[data-vitrine-txt]", sec).innerHTML = `
      <span class="vitrine__tag ${ativo ? "" : "vitrine__tag--breve"}">${ROTULO[sit]}</span>
      <p class="kicker">${vit.destaque || "Em destaque"}</p>
      <h2>${vit.nome}</h2>
      <p>${vit.descricao}</p>
      <ul class="vitrine__lista">${lista.map((t) => `<li>${t}</li>`).join("")}</ul>
      ${col.mostrarPrecos && vit.preco ? `<p class="vitrine__preco">${brl(vit.preco)}</p>` : ""}
      <p class="vitrine__prazo">${prazoCol.texto}</p>
      ${acao}`;
    const img = $("[data-vitrine-img]", sec);
    img.src = vit.img; img.alt = vit.nome;
    imagemOuEmoji(img, vit.emoji);
    $("[data-vitrine-sabores]", sec).innerHTML = vit.sabores.map((id) => {
      const s = sabor(id);
      return `<li class="${saborOk(id) ? "" : "breve"}"><span class="vitrine__mini"><img src="${s.img}" alt="" loading="lazy" width="80" height="80"></span><span>${s.nome}${saborOk(id) ? "" : " <small>em teste</small>"}</span></li>`;
    }).join("");
  }
  col.saquinhos.forEach((p) => $("#saquinhosGrade").appendChild(cartao(p)));

  /* ---------- Calendário do Advento ---------- */
  $("[data-advento-nome]").textContent = adv.nome;
  $("[data-advento-desc]").textContent = adv.descricao;
  $("[data-advento-qtd]").textContent = adv.qtd;
  if (adv.entrega) $("[data-advento-entrega]").textContent = `Entregue ${adv.entrega}`;
  else $("[data-advento-entrega]").remove();
  // o amanteigado de laranja é variação do Amanteigado da Moça, não conta como sabor à parte
  const saborBase = (id) => col.sabores.find((s) => s.id === id)?.variacaoDe || id;
  $("[data-advento-sabores]").textContent = `${new Set(Object.values(adv.dias).map((d) => saborBase(d.sabor))).size} sabores ao longo do mês`;
  $("[data-advento-preco]").textContent = col.mostrarPrecos ? brl(adv.preco) : "";
  $("[data-advento-prazo]").textContent = adv.aviso || prazoAdv.texto;
  const advImg = $("[data-advento-img]");
  advImg.src = adv.img;
  const fotoDia = (d, s) => (adv.imgDia && adv.imgDia[d]) || s.img;
  if (prazoAdv.encerrado) $$("#advento .qtd button").forEach((b) => (b.disabled = true));
  const sitAdv = situacao(adv);
  if (sitAdv === "reserva") {
    $("[data-advento-nome]").insertAdjacentHTML("beforebegin", `<span class="advento__tag advento__tag--reserva">Reservas abertas${adv.reserva.leva ? ` · ${adv.reserva.leva}` : ""}</span>`);
    $("[data-advento-prazo]").textContent = `${adv.reserva.texto} ${prazoAdv.encerrado ? "Reservas encerradas." : prazoAdv.texto ? prazoAdv.texto.replace("Encomendas", "Reservas") + "." : ""}`;
    $("#advento .qtd [data-acao=add]").textContent = "Reservar";
    $("#advento .qtd").insertAdjacentHTML("afterend", avisoReserva());
  } else if (sitAdv === "esgotado") {
    $("[data-advento-nome]").insertAdjacentHTML("beforebegin", '<span class="advento__tag">Esgotado</span>');
    $("[data-advento-prazo]").textContent = "Esta leva de calendários esgotou.";
    $("#advento .qtd").outerHTML = meAviseLeva(adv);
  } else if (sitAdv === "breve") {
    $("[data-advento-nome]").insertAdjacentHTML("beforebegin", '<span class="advento__tag">Em breve</span>');
    $("[data-advento-prazo]").innerHTML = `<span class="advento__breve">Em breve</span> Avisamos quando abrirem as encomendas do calendário.`;
    $("#advento .qtd").outerHTML = meAvise(adv);
  }

  const advGrade = $("#adventoGrade"), dica = $("#adventoDica");
  const diaHoje = hoje.getMonth() === 11 && hoje.getDate() <= 24 ? hoje.getDate() : 0;
  const botoesDia = [];

  // Mostra um dia: destaca o botão, troca o texto e a foto juntos (sempre sincronizados)
  function mostrarDia(d) {
    const dia = adv.dias[d];
    const s = sabor(dia.sabor);
    botoesDia.forEach((x, i) => x.classList.toggle("ativo", i + 1 === d));
    dica.innerHTML = `
      <span class="roteiro__dia">Dia ${d}</span>
      <strong class="roteiro__tema">${dia.tema}</strong>
      <span class="roteiro__reflexao">${dia.reflexao}</span>
      <span class="roteiro__acao"><b>Em família:</b> ${dia.acao}</span>
      <span class="roteiro__biscoito"><b>${s.nome}</b> · ${dia.biscoito}</span>`;
    const nova = fotoDia(d, s);
    if (advImg.getAttribute("src") === nova) return;
    advImg.classList.add("trocando");
    const pre = new Image();
    pre.onload = pre.onerror = () => {
      advImg.src = nova;
      advImg.alt = `${s.nome}, o biscoito do dia ${d}`;
      requestAnimationFrame(() => advImg.classList.remove("trocando"));
    };
    pre.src = nova;
  }

  for (let d = 1; d <= 24; d++) {
    const dia = adv.dias[d];
    const s = sabor(dia.sabor);
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("role", "listitem");
    b.textContent = d;
    b.title = `Dia ${d}: ${dia.tema} · ${s.nome}`;
    b.setAttribute("aria-label", b.title);
    if (dia.tipo) b.classList.add(dia.tipo);
    if (d === diaHoje) b.classList.add("hoje");
    new Image().src = fotoDia(d, s); // pré-carrega para a troca ser instantânea
    b.addEventListener("click", () => mostrarDia(d));
    botoesDia.push(b);
    advGrade.appendChild(b);
  }
  mostrarDia(diaHoje || 1); // já abre com um dia escolhido: nome e foto sempre combinando

  /* ---------- Quantidades ---------- */
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".qtd button[data-acao]");
    if (!btn) return;
    const p = prod(btn.closest(".qtd").dataset.produto);
    const min = p.minimo || 1;
    let q = pedido.get(p.id) || 0;
    if (btn.dataset.acao === "mais") q = q === 0 ? min : q + 1;
    if (btn.dataset.acao === "add") q = q === 0 ? min : q;
    if (btn.dataset.acao === "menos") q = q <= min ? 0 : q - 1;
    q ? pedido.set(p.id, q) : pedido.delete(p.id);
    atualizar();
    if (btn.dataset.acao === "add") abrirSacola();
  });

  /* ---------- Sacola / pedido ---------- */
  const sacola = $("#sacola"), sacolaBtn = $("#sacolaBtn");
  let fundo;
  const itensPedido = () => [...pedido].map(([id, q]) => ({ p: prod(id), q }));

  const sinalReservas = (itens) => itens.filter(({ p }) => ehReserva(p)).reduce((s, { p, q }) => s + (p.preco || 0) * q, 0) / 2;

  function atualizar() {
    $$(".qtd[data-produto]").forEach((box) => {
      const q = pedido.get(box.dataset.produto) || 0;
      $("output", box).textContent = q;
      const card = box.closest(".produto");
      if (card) card.classList.toggle("no-pedido", q > 0);
    });
    const itens = itensPedido();
    const totalQtd = itens.reduce((s, i) => s + i.q, 0);
    sacolaBtn.hidden = totalQtd === 0;
    $("#sacolaQtd").textContent = totalQtd;
    $("#sacolaItens").innerHTML = itens.length
      ? itens.map(({ p, q }) => `<li><span>${q}× ${p.nome}<small>${p.qtd}${ehReserva(p) ? " · reserva" : ""}</small></span>${col.mostrarPrecos ? `<b>${brl(p.preco * q)}</b>` : ""}</li>`).join("")
      : "<li>Seu pedido está vazio.</li>";
    const total = itens.reduce((s, i) => s + (i.p.preco || 0) * i.q, 0);
    const sinal = sinalReservas(itens);
    $("#sacolaTotal").innerHTML = col.mostrarPrecos && total
      ? `Total estimado: ${brl(total)}${sinal ? `<small class="sacola__sinal">Sinal das reservas (50% via Pix): ${brl(sinal)}</small>` : ""}` : "";
    if (!totalQtd && !sacola.hidden) fecharSacola();
  }
  function abrirSacola() {
    sacola.hidden = false;
    sacolaBtn.setAttribute("aria-expanded", "true");
    fundo = document.createElement("div");
    fundo.className = "sacola-fundo";
    fundo.addEventListener("click", fecharSacola);
    document.body.appendChild(fundo);
    $(".sacola__fechar").focus();
  }
  function fecharSacola() {
    sacola.hidden = true;
    sacolaBtn.setAttribute("aria-expanded", "false");
    fundo && fundo.remove();
  }
  sacolaBtn.addEventListener("click", abrirSacola);
  $(".sacola__fechar").addEventListener("click", fecharSacola);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sacola.hidden) fecharSacola(); });

  function mensagemPedido() {
    const nome = $("#pNome").value.trim();
    const data = $("#pData").value;
    const obs = $("#pObs").value.trim();
    const itens = itensPedido();
    const soReserva = itens.every(({ p }) => ehReserva(p));
    const linhas = [
      `Olá! Quero ${soReserva ? "reservar" : "encomendar"} da *${col.titulo}* 🎄`,
      "",
      ...itens.map(({ p, q }) => `• ${q}× ${p.nome} (${p.qtd})${ehReserva(p) ? " · reserva" : ""}${col.mostrarPrecos ? ` — ${brl(p.preco * q)}` : ""}`),
    ];
    const total = itens.reduce((s, i) => s + (i.p.preco || 0) * i.q, 0);
    if (col.mostrarPrecos && total) linhas.push("", `Total estimado: ${brl(total)}`);
    const sinal = sinalReservas(itens);
    if (col.mostrarPrecos && sinal) linhas.push(`Sinal das reservas (50% via Pix): ${brl(sinal)}`);
    linhas.push("");
    if (nome) linhas.push(`Nome: ${nome}`);
    if (data) linhas.push(`Data desejada: ${fmtData(parseData(data), { day: "2-digit", month: "2-digit", year: "numeric" })}`);
    linhas.push(`Entrega ou retirada: ${$("#pEntrega").value}`);
    if (obs) linhas.push(`Obs.: ${obs}`);
    return linhas.join("\n");
  }
  $("#enviarZap").addEventListener("click", () => window.open(linkZap(mensagemPedido()), "_blank", "noopener"));
  $("#enviarMail").addEventListener("click", () => {
    location.href = linkMail(`Pedido — ${col.titulo}`, mensagemPedido().replace(/\*/g, ""));
  });
  const pData = $("#pData");
  pData.min = hoje.toISOString().slice(0, 10);
  pData.max = col.entregaAte;

  /* ---------- Calendário de coleções ---------- */
  function pascoa(ano) { // algoritmo de Meeus/Jones/Butcher
    const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(ano, mes - 1, dia);
  }
  function dataNoAno(regra, ano) {
    const [tipo, a, b] = regra.split(":");
    if (tipo === "fixa") { const [m, d] = a.split("-").map(Number); return new Date(ano, m - 1, d); }
    if (tipo === "pascoa") { const d = pascoa(ano); d.setDate(d.getDate() + Number(a)); return d; }
    if (tipo === "domingo") {
      const d = new Date(ano, Number(a) - 1, 1);
      d.setDate(1 + ((7 - d.getDay()) % 7) + 7 * (Number(b) - 1));
      return d;
    }
    if (tipo === "ultsexta") {
      const d = new Date(ano, Number(a), 0);
      d.setDate(d.getDate() - ((d.getDay() + 2) % 7));
      return d;
    }
  }
  const proxima = (regra) => {
    const d = dataNoAno(regra, hoje.getFullYear());
    return d >= hoje ? d : dataNoAno(regra, hoje.getFullYear() + 1);
  };
  const cal = $("#cal");
  C.calendario
    .map((ev) => ({ ...ev, data: proxima(ev.regra) }))
    .sort((x, y) => x.data - y.data)
    .forEach((ev) => {
      const agora = ev.id === col.id && !prazoCol.encerrado;
      const item = document.createElement("article");
      item.className = "cal__item" + (agora ? " cal__item--agora" : "");
      const msg = `Olá! Quero ser avisado(a) quando abrirem as encomendas de ${ev.nome} 🍪`;
      item.innerHTML = `
        ${ev.img ? `<img class="cal__img" src="${ev.img}" alt="Biscoitos de ${ev.nome}" loading="lazy" width="400" height="300">` : `<div class="ph" aria-hidden="true">${ev.emoji}</div>`}
        <div class="cal__corpo">
          <span class="cal__data">${agora ? "Encomendas abertas" : fmtData(ev.data, { day: "2-digit", month: "short", year: "numeric" }).replace(" de ", " ").replace(".", "")}</span>
          <span class="cal__nome">${ev.nome}</span>
          ${agora ? `<a class="cal__btn" href="#caixas">Ver coleção</a>` : `<a class="cal__btn" data-zap="${msg}" href="#">Me avise</a>`}
        </div>`;
      const img = $("img", item);
      if (img) imagemOuEmoji(img, ev.emoji);
      cal.appendChild(item);
    });

  /* ---------- Menu mobile ---------- */
  const menuBtn = $(".menu-btn"), nav = $("#nav");
  menuBtn.addEventListener("click", () => {
    const aberto = nav.classList.toggle("aberto");
    menuBtn.setAttribute("aria-expanded", aberto);
  });
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) nav.classList.remove("aberto"); });

  ligarContatos();
  atualizar();
})();
