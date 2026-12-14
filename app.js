// Planeta Rueda · reservas, limpieza y finanzas. Todo se guarda en este móvil (localStorage).
"use strict";

const CLAVE = "planetarueda_v1";
const $ = (id) => document.getElementById(id);
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MESES_CORTO = ["E", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const ESTADOS = { pendiente: "Reservado", hecha: "Hecho", cancelada: "Cancelado" };

// ---------- datos ----------
let datos = cargar();
function cargar() {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE));
    if (d && Array.isArray(d.reservas)) {
      if (!Array.isArray(d.gastosGenerales)) d.gastosGenerales = [];
      return d;
    }
  } catch (e) { /* datos rotos: empezamos de cero */ }
  return { reservas: [], gastosGenerales: [], ultimaCopia: null };
}
function persistir() { localStorage.setItem(CLAVE, JSON.stringify(datos)); }
const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---------- utilidades ----------
function num(v) {
  if (typeof v === "number") return v;
  let s = String(v || "").replace(/[€\s]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}
const fmt = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const euros = (n) => fmt.format(n) + " €";
const eurosRedondo = (n) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0 }).format(n) + " €";
const pad = (n) => String(n).padStart(2, "0");
const aTexto = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const hoy = () => aTexto(new Date());
function aFecha(s) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); }
function fechaLarga(s) {
  const d = aFecha(s);
  return DIAS[d.getDay()] + " " + d.getDate() + " de " + MESES[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? " de " + d.getFullYear() : "");
}
function fechaCorta(s) { const d = aFecha(s); return d.getDate() + " " + MESES[d.getMonth()].slice(0, 3) + " " + d.getFullYear(); }
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function estrellasTxt(n) {
  let h = "";
  for (let i = 1; i <= 5; i++) h += i <= n ? "★" : '<span class="vacia">★</span>';
  return '<span class="estrellas-mini" aria-label="Limpieza ' + n + ' de 5">' + h + "</span>";
}
function aviso(t) {
  const a = $("aviso");
  a.textContent = t;
  a.classList.add("visible");
  clearTimeout(aviso.t);
  aviso.t = setTimeout(() => a.classList.remove("visible"), 2200);
}

// cuentas de una reserva
const gastosDe = (r) => (r.gastos || []).reduce((s, g) => s + num(g.importe), 0);
const faltaPorCobrar = (r) => (r.cobrado || r.estado === "cancelada") ? 0 : Math.max(0, num(r.precio) - num(r.senal));

// un cliente se reconoce por su teléfono (o por su nombre si no lo hay)
function claveCliente(nombre, tel) {
  const t = String(tel || "").replace(/\D/g, "").slice(-9);
  if (t.length >= 6) return "t" + t;
  const n = String(nombre || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return n ? "n" + n : "";
}
const claveDe = (r) => claveCliente(r.nombre, r.tel);

// ---------- navegación ----------
let vistaActual = "inicio";
function mostrar(v) {
  document.querySelectorAll(".vista").forEach((el) => el.classList.add("oculta"));
  $("vista-" + v).classList.remove("oculta");
  document.body.classList.toggle("editando", v === "reserva" || v === "cliente" || v === "ajustes");
  document.querySelectorAll(".menu button").forEach((b) => b.classList.toggle("activo", b.dataset.ir === v));
  vistaActual = v;
  window.scrollTo(0, 0);
}
function ir(v) {
  if (v === "inicio") pintarInicio();
  if (v === "calendario") pintarCalendario();
  if (v === "ajustes") { volverA = vistaActual; pintarCopia(); }
  if (v === "clientes") pintarClientes();
  if (v === "finanzas") pintarFinanzas();
  mostrar(v);
}
document.querySelectorAll(".menu button, .losa").forEach((b) => b.onclick = () => ir(b.dataset.ir));

// ---------- calendario ----------
let mesVisto = new Date(); mesVisto.setDate(1);
let diaSel = hoy();

function reservasDelDia(f) {
  return datos.reservas.filter((r) => r.fecha === f).sort((a, b) => (a.inicio || "").localeCompare(b.inicio || ""));
}
function pintarCalendario() {
  const y = mesVisto.getFullYear(), m = mesVisto.getMonth();
  $("mes-titulo").textContent = MESES[m] + " " + y;
  const primero = new Date(y, m, 1);
  const hueco = (primero.getDay() + 6) % 7; // semana empieza en lunes
  const inicio = new Date(y, m, 1 - hueco);
  const porDia = {};
  datos.reservas.forEach((r) => (porDia[r.fecha] = porDia[r.fecha] || []).push(r));
  let h = "";
  const total = Math.ceil((hueco + new Date(y, m + 1, 0).getDate()) / 7) * 7;
  for (let i = 0; i < total; i++) {
    const d = new Date(inicio); d.setDate(inicio.getDate() + i);
    const f = aTexto(d);
    const rs = porDia[f] || [];
    let cls = "dia-cal";
    if (d.getMonth() !== m) cls += " fuera";
    if (f === hoy()) cls += " hoy";
    if (f === diaSel) cls += " sel";
    const puntos = rs.slice(0, 3).map((r) => '<i class="punto p-' + r.estado + '"></i>').join("");
    h += '<button class="' + cls + '" data-f="' + f + '" aria-label="' + fechaLarga(f) + (rs.length ? ", " + rs.length + " reserva(s)" : "") + '">' +
      d.getDate() + '<span class="puntos">' + puntos + "</span></button>";
  }
  $("cal").innerHTML = h;
  $("cal").querySelectorAll(".dia-cal").forEach((b) => b.onclick = () => {
    diaSel = b.dataset.f;
    const d = aFecha(diaSel);
    if (d.getMonth() !== mesVisto.getMonth()) { mesVisto = new Date(d.getFullYear(), d.getMonth(), 1); }
    pintarCalendario();
  });
  pintarDia();
  pintarProximas();
}
function filaReserva(r, conFecha, enFicha) {
  const d = aFecha(r.fecha);
  const izq = conFecha
    ? '<div class="fecha"><b>' + d.getDate() + "</b><small>" + MESES[d.getMonth()].slice(0, 3) + "</small></div>"
    : '<div class="fecha"><b style="font-size:15px">' + esc(r.inicio || "--:--") + "</b><small>" + esc(r.fin || "") + "</small></div>";
  const falta = faltaPorCobrar(r);
  const titulo = enFicha ? (r.evento || "Reserva") : (r.nombre || "Sin nombre");
  const detalle = [enFicha ? "" : r.evento, r.ninos ? r.ninos + " niños" : "", conFecha && r.inicio ? r.inicio : ""].filter(Boolean).join(" · ");
  return '<button class="fila" data-id="' + r.id + '">' + izq +
    '<div class="info"><b>' + esc(titulo) + "</b><small>" + esc(detalle) + "</small><br>" +
    '<span class="etq ' + r.estado + '">' + ESTADOS[r.estado] + "</span>" +
    (r.limpieza ? " " + estrellasTxt(r.limpieza) : "") + "</div>" +
    '<div class="dcha"><b>' + euros(num(r.precio)) + "</b>" + (falta > 0 ? '<small style="color:var(--aviso);font-size:12px">faltan ' + euros(falta) + "</small>" : "") + "</div></button>";
}
function activarFilas(cont) {
  cont.querySelectorAll(".fila[data-id]").forEach((b) => b.onclick = () => abrirReserva(b.dataset.id));
}
function pintarDia() {
  $("dia-titulo").textContent = diaSel === hoy() ? "Hoy · " + fechaLarga(diaSel) : fechaLarga(diaSel);
  const rs = reservasDelDia(diaSel);
  $("dia-lista").innerHTML = rs.length ? rs.map((r) => filaReserva(r, false)).join("") : '<p class="vacio">Día libre.</p>';
  activarFilas($("dia-lista"));
}
function pintarProximas() {
  const h = hoy();
  const rs = datos.reservas.filter((r) => r.fecha >= h && r.estado === "pendiente").sort((a, b) => (a.fecha + (a.inicio || "")).localeCompare(b.fecha + (b.inicio || ""))).slice(0, 8);
  $("proximas").innerHTML = rs.length ? rs.map((r) => filaReserva(r, true)).join("") : '<p class="vacio">No hay reservas próximas.</p>';
  activarFilas($("proximas"));
}
$("mes-ant").onclick = () => { mesVisto.setMonth(mesVisto.getMonth() - 1); pintarCalendario(); };
$("mes-sig").onclick = () => { mesVisto.setMonth(mesVisto.getMonth() + 1); pintarCalendario(); };

// ---------- editor de reserva ----------
let actual = null;     // copia de la reserva que se está editando
let esNueva = false;
let volverA = "calendario";

function nuevaReserva(fecha, desde) {
  actual = { id: nuevoId(), fecha: fecha, inicio: "", fin: "", evento: "", ninos: "", nombre: "", tel: "", precio: "", senal: "", cobrado: false,
    gastos: [], limpieza: 0, cierre: "", notas: "", estado: "pendiente" };
  esNueva = true;
  volverA = desde;
  rellenarEditor();
  mostrar("reserva");
  $("r-nombre").focus();
}
$("nueva-reserva").onclick = () => nuevaReserva(diaSel, "calendario");
function abrirReserva(id) {
  const r = datos.reservas.find((x) => x.id === id);
  if (!r) return;
  actual = JSON.parse(JSON.stringify(r));
  esNueva = false;
  volverA = vistaActual === "reserva" ? volverA : vistaActual;
  rellenarEditor();
  mostrar("reserva");
}
function rellenarEditor() {
  const r = actual;
  $("titulo-reserva").textContent = esNueva ? "Nueva reserva" : (r.nombre || "Reserva");
  $("r-estado").value = r.estado;
  $("r-fecha").value = r.fecha;
  $("r-inicio").value = r.inicio || "";
  $("r-fin").value = r.fin || "";
  $("r-evento").value = r.evento || "";
  $("r-ninos").value = r.ninos || "";
  $("r-nombre").value = r.nombre || "";
  $("r-tel").value = r.tel || "";
  $("r-precio").value = r.precio !== "" && r.precio != null ? fmt.format(num(r.precio)) : "";
  $("r-senal").value = r.senal !== "" && r.senal != null ? fmt.format(num(r.senal)) : "";
  $("r-cobrado").checked = !!r.cobrado;
  $("r-cierre").value = r.cierre || "";
  $("r-notas").value = r.notas || "";
  $("borrar").classList.toggle("oculta", esNueva);
  resetBorrar();
  pintarGastos();
  pintarEstrellas();
  pintarCobro();
  pintarAvisoCliente();
  rellenarListaClientes();
}
function leerEditor() {
  const r = actual;
  r.estado = $("r-estado").value;
  r.fecha = $("r-fecha").value || r.fecha;
  r.inicio = $("r-inicio").value;
  r.fin = $("r-fin").value;
  r.evento = $("r-evento").value.trim();
  r.ninos = $("r-ninos").value;
  r.nombre = $("r-nombre").value.trim();
  r.tel = $("r-tel").value.trim();
  r.precio = num($("r-precio").value);
  r.senal = num($("r-senal").value);
  r.cobrado = $("r-cobrado").checked;
  r.cierre = $("r-cierre").value.trim();
  r.notas = $("r-notas").value.trim();
}
function pintarCobro() {
  const precio = num($("r-precio").value), senal = num($("r-senal").value);
  const p = $("r-falta");
  if ($("r-estado").value === "cancelada") { p.textContent = ""; }
  else if ($("r-cobrado").checked) { p.textContent = "Cobrado entero"; p.className = "falta ok"; }
  else if (precio > 0) {
    const f = Math.max(0, precio - senal);
    p.textContent = f > 0 ? "Falta por cobrar: " + euros(f) : "Cobrado entero";
    p.className = "falta" + (f > 0 ? "" : " ok");
  } else p.textContent = "";
  const g = actual.gastos.reduce((s, x) => s + num(x.importe), 0);
  const ing = $("r-estado").value === "cancelada" ? 0 : precio;
  $("s-ingreso").textContent = euros(ing);
  $("s-gastos").textContent = euros(g);
  $("s-beneficio").textContent = euros(ing - g);
  $("s-beneficio").classList.toggle("negativo", ing - g < 0);
}
["r-precio", "r-senal"].forEach((id) => {
  $(id).oninput = pintarCobro;
  $(id).onblur = () => { if ($(id).value.trim()) $(id).value = fmt.format(num($(id).value)); };
});
$("r-cobrado").onchange = pintarCobro;
$("r-estado").onchange = pintarCobro;

// gastos de la reserva
function pintarGastos() {
  const c = $("gastos");
  c.innerHTML = actual.gastos.map((g, i) =>
    '<div class="gasto"><input data-i="' + i + '" data-k="concepto" value="' + esc(g.concepto) + '" placeholder="Concepto" list="conceptos-gasto">' +
    '<input data-i="' + i + '" data-k="importe" inputmode="decimal" value="' + (g.importe !== "" ? esc(fmt.format(num(g.importe))) : "") + '" placeholder="€">' +
    '<button class="quitar" data-i="' + i + '" aria-label="Quitar gasto">×</button></div>').join("") +
    '<datalist id="conceptos-gasto"><option value="Limpieza"><option value="Monitores"><option value="Comida y bebida"><option value="Material"><option value="Hinchable"><option value="Reparación"></datalist>';
  c.querySelectorAll("input").forEach((inp) => {
    inp.oninput = () => { actual.gastos[inp.dataset.i][inp.dataset.k] = inp.value; pintarCobro(); };
    if (inp.dataset.k === "importe") inp.onblur = () => { if (inp.value.trim()) inp.value = fmt.format(num(inp.value)); };
  });
  c.querySelectorAll(".quitar").forEach((b) => b.onclick = () => { actual.gastos.splice(+b.dataset.i, 1); pintarGastos(); pintarCobro(); });
}
$("anadir-gasto").onclick = () => {
  actual.gastos.push({ concepto: "", importe: "" });
  pintarGastos();
  const ins = $("gastos").querySelectorAll(".gasto input[data-k=concepto]");
  ins[ins.length - 1].focus();
};

// limpieza
const TEXTO_ESTRELLAS = ["Sin puntuar", "Muy mal: hubo que limpiar mucho o hubo desperfectos", "Mal", "Normal", "Bien", "Impecable"];
function pintarEstrellas() {
  $("estrellas").querySelectorAll("button").forEach((b) => {
    b.classList.toggle("on", +b.dataset.n <= actual.limpieza);
    b.setAttribute("aria-checked", +b.dataset.n === actual.limpieza);
  });
  $("estrellas-txt").textContent = TEXTO_ESTRELLAS[actual.limpieza || 0];
}
$("estrellas").querySelectorAll("button").forEach((b) => b.onclick = () => {
  actual.limpieza = actual.limpieza === +b.dataset.n ? 0 : +b.dataset.n;
  pintarEstrellas();
});
$("marcar-hecha").onclick = () => {
  if (!actual.limpieza) { aviso("Pon antes las estrellas de limpieza"); return; }
  $("r-estado").value = "hecha";
  pintarCobro();
  guardar();
};

// aviso de cliente que repite
function historial(clave, sinId) {
  if (!clave) return [];
  return datos.reservas.filter((r) => r.id !== sinId && claveDe(r) === clave).sort((a, b) => b.fecha.localeCompare(a.fecha));
}
function pintarAvisoCliente() {
  const caja = $("aviso-cliente");
  const clave = claveCliente($("r-nombre").value, $("r-tel").value);
  const hs = historial(clave, actual.id);
  if (!hs.length) { caja.classList.add("oculta"); return; }
  const puntuadas = hs.filter((r) => r.limpieza);
  const media = puntuadas.length ? puntuadas.reduce((s, r) => s + r.limpieza, 0) / puntuadas.length : 0;
  const peor = puntuadas.length ? Math.min(...puntuadas.map((r) => r.limpieza)) : 0;
  caja.className = "aviso-cliente" + (puntuadas.length ? (media < 3 || peor <= 2 ? " mal" : media >= 4 ? " bien" : "") : "");
  let titulo = "Ya ha reservado " + hs.length + (hs.length === 1 ? " vez" : " veces");
  if (puntuadas.length) titulo += " · limpieza media " + media.toFixed(1).replace(".", ",") + "/5";
  if (puntuadas.length && (media < 3 || peor <= 2)) titulo = "⚠ " + titulo;
  caja.innerHTML = "<b>" + titulo + "</b><ul>" + hs.slice(0, 3).map((r) =>
    "<li>" + fechaCorta(r.fecha) + (r.evento ? " (" + esc(r.evento) + ")" : "") + ": " +
    (r.limpieza ? estrellasTxt(r.limpieza) : ESTADOS[r.estado].toLowerCase()) + (r.cierre ? " · " + esc(r.cierre) : "") + "</li>").join("") + "</ul>";
  caja.classList.remove("oculta");
}
function rellenarListaClientes() {
  const vistos = {};
  datos.reservas.forEach((r) => { if (r.nombre) vistos[r.nombre] = r.tel; });
  $("clientes-lista").innerHTML = Object.keys(vistos).sort().map((n) => '<option value="' + esc(n) + '">').join("");
}
$("r-tel").oninput = pintarAvisoCliente;
$("r-nombre").oninput = () => {
  // si elige un cliente de la lista y no hay teléfono, se lo ponemos
  const n = $("r-nombre").value.trim();
  if (!$("r-tel").value) {
    const r = datos.reservas.filter((x) => x.nombre === n && x.tel).sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
    if (r) $("r-tel").value = r.tel;
  }
  pintarAvisoCliente();
};

// guardar / borrar
function guardar() {
  leerEditor();
  if (!actual.nombre) { aviso("Falta el nombre del cliente"); $("r-nombre").focus(); return; }
  actual.gastos = actual.gastos.filter((g) => g.concepto.trim() || num(g.importe)).map((g) => ({ concepto: g.concepto.trim(), importe: num(g.importe) }));
  const i = datos.reservas.findIndex((r) => r.id === actual.id);
  if (i >= 0) datos.reservas[i] = actual; else datos.reservas.push(actual);
  persistir();
  diaSel = actual.fecha;
  const d = aFecha(diaSel); mesVisto = new Date(d.getFullYear(), d.getMonth(), 1);
  aviso("Guardado");
  volver();
}
$("guardar").onclick = guardar;
function resetBorrar() { $("borrar").classList.remove("seguro"); $("borrar").textContent = "Borrar"; }
$("borrar").onclick = () => {
  const b = $("borrar");
  if (!b.classList.contains("seguro")) {
    b.classList.add("seguro");
    b.textContent = "¿Seguro? Toca otra vez para borrar";
    clearTimeout(b.t); b.t = setTimeout(resetBorrar, 4000);
    return;
  }
  datos.reservas = datos.reservas.filter((r) => r.id !== actual.id);
  persistir();
  aviso("Reserva borrada");
  volver();
};
function volver() {
  if (volverA === "cliente" && fichaClave) { pintarFicha(fichaClave); mostrar("cliente"); return; }
  if (volverA === "clientes") { pintarClientes(); mostrar("clientes"); return; }
  if (volverA === "finanzas") { pintarFinanzas(); mostrar("finanzas"); return; }
  if (volverA === "inicio") { pintarInicio(); mostrar("inicio"); return; }
  pintarCalendario();
  mostrar("calendario");
}
$("volver").onclick = volver;

// ---------- clientes ----------
function agruparClientes() {
  const g = {};
  datos.reservas.forEach((r) => {
    const k = claveDe(r);
    if (!k) return;
    (g[k] = g[k] || []).push(r);
  });
  return Object.entries(g).map(([clave, rs]) => {
    rs.sort((a, b) => b.fecha.localeCompare(a.fecha));
    const p = rs.filter((r) => r.limpieza);
    return {
      clave, reservas: rs, nombre: rs[0].nombre, tel: rs.find((r) => r.tel)?.tel || "",
      media: p.length ? p.reduce((s, r) => s + r.limpieza, 0) / p.length : 0,
      peor: p.length ? Math.min(...p.map((r) => r.limpieza)) : 0,
      gastado: rs.filter((r) => r.estado !== "cancelada").reduce((s, r) => s + num(r.precio), 0),
    };
  });
}
function pintarClientes() {
  const q = $("buscar").value.trim().toLowerCase();
  const lista = agruparClientes()
    .filter((c) => !q || c.nombre.toLowerCase().includes(q) || c.tel.replace(/\s/g, "").includes(q.replace(/\s/g, "")))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  $("sin-clientes").classList.toggle("oculta", lista.length > 0);
  $("clientes").innerHTML = lista.map((c) => {
    const mal = c.media && (c.media < 3 || c.peor <= 2);
    return '<button class="fila" data-c="' + esc(c.clave) + '"><div class="info"><b>' + esc(c.nombre) + "</b><small>" +
      esc(c.tel || "sin teléfono") + " · " + c.reservas.length + (c.reservas.length === 1 ? " reserva" : " reservas") + "</small><br>" +
      (c.media ? estrellasTxt(Math.round(c.media)) : '<span class="etq cancelada">sin puntuar</span>') + (mal ? ' <span class="etq mal">dejó mal el terreno</span>' : "") +
      '</div><div class="dcha"><b>' + eurosRedondo(c.gastado) + "</b></div></button>";
  }).join("");
  $("clientes").querySelectorAll(".fila").forEach((b) => b.onclick = () => { pintarFicha(b.dataset.c); mostrar("cliente"); });
}
$("buscar").oninput = pintarClientes;

let fichaClave = null;
function pintarFicha(clave) {
  fichaClave = clave;
  const c = agruparClientes().find((x) => x.clave === clave);
  if (!c) { pintarClientes(); mostrar("clientes"); return; }
  $("cl-nombre").textContent = c.nombre;
  $("cl-ficha").innerHTML =
    '<p class="ayuda" style="margin:0 0 14px">' + esc(c.tel || "Sin teléfono") + "</p>" +
    '<div class="ficha-cab"><div class="kpi"><small>Reservas</small><b>' + c.reservas.length + "</b></div>" +
    '<div class="kpi"><small>Limpieza media</small><b>' + (c.media ? c.media.toFixed(1).replace(".", ",") + "/5" : "—") + "</b></div>" +
    '<div class="kpi" style="grid-column:1/-1"><small>Total facturado</small><b>' + euros(c.gastado) + "</b></div></div>" +
    "<h3>Historial</h3>" + c.reservas.map((r) => filaReserva(r, true, true) + (r.cierre ? '<p class="ayuda" style="margin:6px 0 0 58px">🧹 ' + esc(r.cierre) + "</p>" : "")).join("");
  activarFilas($("cl-ficha"));
}
$("volver-cliente").onclick = () => { pintarClientes(); mostrar("clientes"); };

// ---------- finanzas ----------
let anoVisto = new Date().getFullYear();
function cuentasAno(y) {
  const meses = Array.from({ length: 12 }, () => ({ ing: 0, gas: 0, n: 0 }));
  datos.reservas.forEach((r) => {
    const d = aFecha(r.fecha);
    if (d.getFullYear() !== y || r.estado === "cancelada") return;
    const m = meses[d.getMonth()];
    m.ing += num(r.precio);
    m.gas += gastosDe(r);
    m.n++;
  });
  datos.gastosGenerales.forEach((g) => {
    const d = aFecha(g.fecha);
    if (d.getFullYear() === y) meses[d.getMonth()].gas += num(g.importe);
  });
  return meses;
}
function pintarFinanzas() {
  const y = anoVisto;
  $("ano-titulo").textContent = y;
  const meses = cuentasAno(y);
  const ing = meses.reduce((s, m) => s + m.ing, 0), gas = meses.reduce((s, m) => s + m.gas, 0), n = meses.reduce((s, m) => s + m.n, 0);
  $("k-ingresos").textContent = eurosRedondo(ing);
  $("k-gastos").textContent = eurosRedondo(gas);
  $("k-beneficio").textContent = eurosRedondo(ing - gas);
  const pendientes = datos.reservas.filter((r) => aFecha(r.fecha).getFullYear() === y && faltaPorCobrar(r) > 0);
  const totalPend = pendientes.reduce((s, r) => s + faltaPorCobrar(r), 0);
  $("k-extra").textContent = n + (n === 1 ? " reserva" : " reservas") + (n ? " · media " + eurosRedondo(ing / n) + " por reserva" : "") +
    (totalPend > 0 ? " · faltan por cobrar " + euros(totalPend) : "");

  // gráfica de barras: ingresos y gastos por mes
  const max = Math.max(1, ...meses.map((m) => Math.max(m.ing, m.gas)));
  const paso = escalaBonita(max);
  const tope = Math.ceil(max / paso) * paso;
  let h = "";
  for (let v = paso; v <= tope; v += paso) h += '<div class="guia" style="bottom:' + (v / tope * 100) + '%"><span>' + eurosRedondo(v) + "</span></div>";
  h += meses.map((m, i) =>
    '<div class="gmes" data-m="' + i + '"><div class="barra-g ing" style="height:' + (m.ing / tope * 100) + '%"></div>' +
    '<div class="barra-g gas" style="height:' + (m.gas / tope * 100) + '%"></div></div>').join("");
  $("grafica").innerHTML = h;
  if (!$("ejes")) $("grafica").insertAdjacentHTML("afterend", '<div class="ejes" id="ejes">' + MESES_CORTO.map((x) => "<span>" + x + "</span>").join("") + "</div>");
  const tip = $("tip");
  $("grafica").querySelectorAll(".gmes").forEach((g) => {
    const enseñar = () => {
      const m = meses[+g.dataset.m];
      $("grafica").querySelectorAll(".gmes").forEach((x) => x.classList.toggle("activo", x === g));
      tip.innerHTML = "<b>" + MESES[+g.dataset.m] + "</b><br>" +
        '<i style="background:var(--ing)"></i>Ingresos ' + euros(m.ing) + "<br>" +
        '<i style="background:var(--gas)"></i>Gastos ' + euros(m.gas) + "<br>Beneficio " + euros(m.ing - m.gas);
      tip.classList.remove("oculta");
      const caja = g.parentElement.parentElement.getBoundingClientRect(), r = g.getBoundingClientRect();
      let x = r.left - caja.left + r.width / 2 - tip.offsetWidth / 2;
      x = Math.max(0, Math.min(x, caja.width - tip.offsetWidth));
      tip.style.left = x + "px";
      tip.style.top = ($("grafica").offsetTop + 8) + "px";
    };
    g.onpointerenter = enseñar;
    g.onclick = enseñar;
  });
  $("grafica").onpointerleave = (e) => { if (e.pointerType === "mouse") { tip.classList.add("oculta"); $("grafica").querySelectorAll(".gmes").forEach((x) => x.classList.remove("activo")); } };

  // tabla
  $("tabla-meses").innerHTML = meses.map((m, i) => {
    const b = m.ing - m.gas;
    return '<tr class="' + (m.n || m.gas ? "" : "sin") + '"><td>' + MESES[i][0].toUpperCase() + MESES[i].slice(1, 3) + "</td><td>" + (m.n || "") + "</td><td>" + eurosRedondo(m.ing) +
      "</td><td>" + eurosRedondo(m.gas) + '</td><td class="' + (b < 0 ? "neg" : "") + '">' + eurosRedondo(b) + "</td></tr>";
  }).join("");
  $("tabla-total").innerHTML = "<tr><td>Año</td><td>" + n + "</td><td>" + eurosRedondo(ing) + "</td><td>" + eurosRedondo(gas) + '</td><td class="' + (ing - gas < 0 ? "neg" : "") + '">' + eurosRedondo(ing - gas) + "</td></tr>";

  pintarGastosGenerales();
}
function escalaBonita(max) {
  const bruto = max / 4;
  const pot = Math.pow(10, Math.floor(Math.log10(bruto)));
  const f = bruto / pot;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pot;
}
function pintarGastosGenerales() {
  const y = anoVisto;
  const lista = datos.gastosGenerales.filter((g) => aFecha(g.fecha).getFullYear() === y).sort((a, b) => b.fecha.localeCompare(a.fecha));
  $("gastos-gen").innerHTML = lista.length ? lista.map((g) =>
    '<div class="fila"><div class="fecha"><b style="font-size:16px">' + aFecha(g.fecha).getDate() + "</b><small>" + MESES[aFecha(g.fecha).getMonth()].slice(0, 3) + "</small></div>" +
    '<div class="info"><b>' + esc(g.concepto) + '</b></div><div class="dcha"><b>' + euros(num(g.importe)) + "</b></div>" +
    '<button class="quitar" data-id="' + g.id + '" aria-label="Quitar gasto">×</button></div>').join("") : '<p class="vacio">Sin gastos generales este año.</p>';
  $("gastos-gen").querySelectorAll(".quitar").forEach((b) => b.onclick = () => {
    if (b.dataset.seguro) {
      datos.gastosGenerales = datos.gastosGenerales.filter((g) => g.id !== b.dataset.id);
      persistir(); pintarFinanzas(); aviso("Gasto quitado");
    } else { b.dataset.seguro = "1"; b.textContent = "¿?"; b.style.color = "var(--mal)"; aviso("Toca otra vez para quitarlo"); }
  });
}
$("g-anadir").onclick = () => {
  const concepto = $("g-concepto").value.trim(), importe = num($("g-importe").value), fecha = $("g-fecha").value || hoy();
  if (!concepto || !importe) { aviso("Pon concepto e importe"); return; }
  datos.gastosGenerales.push({ id: nuevoId(), fecha, concepto, importe });
  persistir();
  $("g-concepto").value = ""; $("g-importe").value = "";
  anoVisto = aFecha(fecha).getFullYear();
  pintarFinanzas();
  aviso("Gasto añadido");
};
$("ano-ant").onclick = () => { anoVisto--; $("tip").classList.add("oculta"); pintarFinanzas(); };
$("ano-sig").onclick = () => { anoVisto++; $("tip").classList.add("oculta"); pintarFinanzas(); };

// ---------- copia de seguridad ----------
$("ir-ajustes").onclick = () => ir("ajustes");
$("volver-ajustes").onclick = volver;
function pintarCopia() {
  $("ultima-copia").textContent = (datos.ultimaCopia ? "Última copia: " + fechaCorta(datos.ultimaCopia) + ". " : "Todavía no has hecho ninguna copia. ") +
    datos.reservas.length + " reservas guardadas.";
}
$("exportar").onclick = async () => {
  const nombre = "copia_planetarueda_" + hoy() + ".json";
  datos.ultimaCopia = hoy(); persistir();
  const archivo = new File([JSON.stringify(datos, null, 1)], nombre, { type: "application/json" });
  pintarCopia();
  if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo], title: nombre }); return; } catch (err) { if (err.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(archivo);
  a.download = nombre;
  a.click();
};
$("importar").onchange = async (ev) => {
  const f = ev.target.files[0];
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!Array.isArray(d.reservas)) throw new Error();
    if (!confirm("Se cambiará lo que hay ahora por la copia (" + d.reservas.length + " reservas). ¿Seguir?")) return;
    if (!Array.isArray(d.gastosGenerales)) d.gastosGenerales = [];
    datos = d;
    persistir();
    pintarCopia();
    aviso("Copia recuperada");
  } catch (e) {
    aviso("Ese archivo no es una copia válida");
  } finally { ev.target.value = ""; }
};


// ---------- inicio (menú principal) ----------
function pintarInicio() {
  const ahora = new Date(), h = hoy();
  const hora = ahora.getHours();
  $("saludo").textContent = hora < 6 ? "Buenas noches" : hora < 14 ? "Buenos días" : hora < 21 ? "Buenas tardes" : "Buenas noches";
  $("fecha-hoy").textContent = fechaLarga(h);

  // tarjeta grande: lo de hoy o lo próximo
  const deHoy = reservasDelDia(h).filter((r) => r.estado !== "cancelada");
  const prox = datos.reservas.filter((r) => r.fecha > h && r.estado === "pendiente")
    .sort((a, b) => (a.fecha + (a.inicio || "")).localeCompare(b.fecha + (b.inicio || "")))[0];
  const hero = $("hero");
  if (deHoy.length) {
    const r = deHoy[0];
    hero.dataset.id = r.id;
    hero.innerHTML = '<small>' + (deHoy.length > 1 ? "Hoy hay " + deHoy.length + " eventos" : "Hoy hay evento") + '</small>' +
      '<b>' + esc(r.nombre || "Sin nombre") + '</b><span>' + esc([r.evento, r.inicio && (r.inicio + (r.fin ? "–" + r.fin : "")), r.ninos && r.ninos + " niños"].filter(Boolean).join(" · ")) + '</span>' +
      (faltaPorCobrar(r) > 0 ? '<em>Faltan ' + euros(faltaPorCobrar(r)) + ' por cobrar</em>' : '<em>Cobrado</em>');
  } else if (prox) {
    const d = aFecha(prox.fecha);
    const dias = Math.round((d - aFecha(h)) / 86400000);
    hero.dataset.id = prox.id;
    hero.innerHTML = '<small>Hoy, día libre · próximo evento ' + (dias === 1 ? "mañana" : "en " + dias + " días") + '</small>' +
      '<b>' + esc(prox.nombre || "Sin nombre") + '</b><span>' + esc([fechaLarga(prox.fecha), prox.inicio, prox.evento].filter(Boolean).join(" · ")) + '</span>';
  } else {
    hero.dataset.id = "";
    hero.innerHTML = '<small>Hoy, día libre</small><b>No hay reservas próximas</b><span>Pulsa «Nueva reserva» para apuntar la primera.</span>';
  }

  // servicios pasados sin cerrar (sin estrellas)
  const sinCerrar = datos.reservas.filter((r) => r.fecha < h && r.estado === "pendiente").sort((a, b) => b.fecha.localeCompare(a.fecha));
  const porCobrar = datos.reservas.filter((r) => r.fecha < h && faltaPorCobrar(r) > 0).reduce((s, r) => s + faltaPorCobrar(r), 0);
  let p = "";
  if (sinCerrar.length) p += '<button class="tarea" data-id="' + sinCerrar[0].id + '"><span class="t-ico">🧹</span><span><b>' +
    (sinCerrar.length === 1 ? "1 servicio por cerrar" : sinCerrar.length + " servicios por cerrar") + '</b><small>Puntúa cómo dejaron el terreno: ' + esc(sinCerrar[0].nombre || "") + '</small></span><i>›</i></button>';
  if (porCobrar > 0) p += '<div class="tarea quieta"><span class="t-ico">💶</span><span><b>Pendiente de cobrar: ' + euros(porCobrar) + '</b><small>De eventos que ya se han hecho</small></span></div>';
  $("ini-pendientes").innerHTML = p;
  $("ini-pendientes").querySelectorAll(".tarea[data-id]").forEach((b) => b.onclick = () => { abrirReserva(b.dataset.id); volverA = "inicio"; });

  // datos de cada losa
  const y = ahora.getFullYear(), m = ahora.getMonth();
  const delMes = datos.reservas.filter((r) => { const d = aFecha(r.fecha); return d.getFullYear() === y && d.getMonth() === m && r.estado !== "cancelada"; });
  $("l-cal").textContent = delMes.length ? delMes.length + (delMes.length === 1 ? " reserva" : " reservas") + " este mes" : "Mes libre";
  const nCli = agruparClientes().length;
  $("l-cli").textContent = nCli ? nCli + (nCli === 1 ? " cliente" : " clientes") : "Aún ninguno";
  const mes = cuentasAno(y)[m];
  $("l-fin").textContent = "Beneficio de " + MESES[m] + ": " + eurosRedondo(mes.ing - mes.gas);
  const dc = datos.ultimaCopia ? Math.round((aFecha(h) - aFecha(datos.ultimaCopia)) / 86400000) : null;
  $("l-copia").textContent = dc === null ? "Sin copia todavía" : dc === 0 ? "Hecha hoy" : "Hace " + dc + (dc === 1 ? " día" : " días");
  $("l-copia").parentNode.classList.toggle("alerta", datos.reservas.length > 0 && (dc === null || dc > 14));
}
$("ini-nueva").onclick = () => nuevaReserva(hoy(), "inicio");
$("hero").onclick = () => { if ($("hero").dataset.id) { abrirReserva($("hero").dataset.id); volverA = "inicio"; } else nuevaReserva(hoy(), "inicio"); };

// ---------- arranque ----------
$("g-fecha").value = hoy();
pintarCalendario();
pintarInicio();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
