/**
 * ENCUESTA "¿A QUÉ CIUDAD LLEVAMOS BACK TO EDM 2016?" · Fan Tribute
 * Va en una hoja NUEVA de Google Sheets (Extensiones → Apps Script → pegar todo → Guardar).
 *
 * 1. Ejecuta "preparar" una vez y acepta los permisos: crea las pestañas Votos y Resumen.
 * 2. Implementar → Nueva implementación → Aplicación web · Ejecutar como: Yo · Acceso: Cualquier persona.
 * 3. La URL que termina en /exec va en la página encuesta-ciudades.html.
 *
 * Cada celular cuenta una vez: si la persona vuelve a votar, se actualiza su fila.
 */
const VOTOS = 'Votos', RESUMEN = 'Resumen';
const CIUDADES = ['Medellín', 'Cartagena', 'Cali', 'Villavicencio'];
const PARCHE = ['Voy solo', '2 o 3', '4 o más'];
const COLUMNAS = ['Fecha', 'Ciudad', 'Con cuántos va', 'Nombre', 'WhatsApp', 'Autoriza que le avisen', 'ID celular'];

function preparar() {
  hojaVotos_();
  resumir_();
  Logger.log('Listo. Ahora: Implementar → Nueva implementación → Aplicación web.');
}

function doGet() { return json_({ ok: true, status: 'encuesta_activa' }); }

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, status: 'json_invalido' }); }
  if (b.web) return json_({ ok: true });                         // campo trampa: solo lo llenan los bots
  const id = String(b.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 40);
  const ciudad = ciudad_(b.ciudad);
  if (id.length < 8) return json_({ ok: false, status: 'sin_id' });
  if (!ciudad) return json_({ ok: false, status: 'falta_ciudad' });
  const avisar = b.avisar === true;
  // Nombre y WhatsApp solo se guardan si la persona autorizó que le escriban.
  const fila = [new Date(), ciudad, PARCHE.indexOf(b.parche) >= 0 ? b.parche : '',
    avisar ? texto_(b.nombre, 60) : '', avisar ? String(b.whatsapp || '').replace(/\D/g, '').slice(0, 15) : '', avisar ? 'Sí' : 'No', id];

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json_({ ok: false, status: 'ocupado' });
  try {
    const sh = hojaVotos_(), n = sh.getLastRow() - 1;
    const ids = n > 0 ? sh.getRange(2, 7, n, 1).getValues().map(function (r) { return String(r[0]); }) : [];
    const i = ids.indexOf(id), r = i >= 0 ? i + 2 : sh.getLastRow() + 1;
    if (r > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 200);
    sh.getRange(r, 1, 1, COLUMNAS.length).setValues([fila]);
    SpreadsheetApp.flush();
    resumir_();
    return json_({ ok: true, status: i >= 0 ? 'actualizado' : 'guardado' });
  } finally { lock.releaseLock(); }
}

/** Une "cali", "CALI " y "Cali"; las demás ciudades quedan con mayúscula inicial. */
function ciudad_(v) {
  const t = texto_(v, 40);
  if (!t) return '';
  const k = clave_(t);
  for (let i = 0; i < CIUDADES.length; i++) if (clave_(CIUDADES[i]) === k) return CIUDADES[i];
  return t.toLowerCase().replace(/(^|[\s-])(\S)/g, function (m, a, c) { return a + c.toUpperCase(); });
}
function clave_(v) { return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
/** Limpia el texto y evita que algo como "=FORMULA()" se ejecute en la hoja. */
function texto_(v, max) { return String(v || '').replace(/[\r\n\t]+/g, ' ').trim().replace(/^[=+\-@]+/, '').trim().slice(0, max); }

function resumir_() {
  const d = hojaVotos_().getDataRange().getValues().slice(1).filter(function (r) { return r[1]; });
  const c = {};
  CIUDADES.forEach(function (n) { c[clave_(n)] = { n: n, v: 0, p: [0, 0, 0], a: 0 }; });
  d.forEach(function (r) {
    const k = clave_(r[1]);
    if (!c[k]) c[k] = { n: r[1], v: 0, p: [0, 0, 0], a: 0 };
    c[k].v++;
    const j = PARCHE.indexOf(r[2]); if (j >= 0) c[k].p[j]++;
    if (r[5] === 'Sí') c[k].a++;
  });
  const filas = Object.keys(c).map(function (k) { return c[k]; }).sort(function (x, y) { return y.v - x.v; })
    .map(function (x) { return [x.n, x.v, d.length ? x.v / d.length : 0].concat(x.p, [x.a]); });
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(RESUMEN) || ss.insertSheet(RESUMEN, 0);
  sh.clearContents();
  const todo = [['Ciudad', 'Votos', '%'].concat(PARCHE, ['Quieren aviso'])].concat(filas, [['TOTAL', d.length, d.length ? 1 : 0, '', '', '', '']]);
  sh.getRange(1, 1, todo.length, 7).setValues(todo);
  sh.getRange(1, 1, 1, 7).setFontWeight('bold');
  sh.getRange(2, 3, todo.length - 1, 1).setNumberFormat('0%');
}

function hojaVotos_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(VOTOS);
  if (!sh) {
    sh = ss.insertSheet(VOTOS);
    sh.getRange(1, 1, 1, COLUMNAS.length).setValues([COLUMNAS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
