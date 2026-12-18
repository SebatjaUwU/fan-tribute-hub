/**
 * Bonos de consumo de Last Summer (por ejemplo $40.000 para el bar).
 *
 * Cómo funciona:
 *  - crearBonoGabriel (o crearBono_) crea el bono en la pestaña "Bonos" y le manda
 *    al cliente un correo con un QR.
 *  - En el bar escanean el QR con la cámara del celular: abre la página del bono,
 *    ve el nombre y el saldo, escribe cuánto se consumió, pone el PIN del staff y
 *    le da "Descontar". El saldo baja y queda anotado en la hoja.
 *  - El cliente también puede abrir su QR para ver cuánto saldo le queda, pero
 *    sin el PIN no puede descontar nada.
 *
 * Hay dos tipos de bono (columna Tipo):
 *  - PESOS   → saldo en plata, ej. $40.000 (es el que se usa si la dejas vacía).
 *  - BEBIDAS → saldo en bebidas, ej. 5 bebidas del combo de 5 boletas General.
 *
 * Crear bonos desde el celular: en la pestaña "Bonos" escribe en una fila nueva
 * solo Nombre, Correo, Valor y Tipo (deja Código vacío). En máximo 5 minutos el
 * script le pone código, le manda el QR al cliente y te avisa.
 *
 * Necesita la propiedad STAFF_PIN y el script implementado como Aplicación web
 * (Ejecutar como: Yo · Acceso: Cualquier persona).
 */

const BONOS_HOJA = 'Bonos';
const BONOS_HEADERS = ['Código', 'Nombre', 'Correo', 'Valor', 'Saldo', 'Creado', 'Último uso', 'Movimientos', 'Tipo'];
const BONO_URL = 'https://fan-tributecolombia.netlify.app/eventos-hub/eventos/bono-last-summer.html?c=';

/** Bono de $40.000 de consumo para Gabriel Cárdenas (negociado por WhatsApp). Ejecútala UNA vez. */
function crearBonoGabriel() {
  crearBono_('Gabriel Cardenas', 'gabrielcaroc@gmail.com', 40000);
}

/** Bono de $135.000 para Catalina Buitrago (devolución de 3 boletas General). Ya se creó el 18/12: no hace falta volver a ejecutarla. */
function crearBonoCatalina() {
  crearBono_('Catalina Buitrago', 'katalinabuitrago19@gmail.com', 135000);
}

/** Crea un bono, lo guarda en la hoja y le manda el QR por correo. tipo: 'PESOS' (default) o 'BEBIDAS'. */
function crearBono_(nombre, email, valor, tipo) {
  tipo = tipoBono_(tipo);
  const sh = hojaBonos_();
  const datos = sh.getDataRange().getValues();
  for (let i = 1; i < datos.length; i++) {
    if (datos[i][0] && String(datos[i][2]).toLowerCase() === email.toLowerCase() && Number(datos[i][3]) === valor && tipoBono_(datos[i][8]) === tipo) {
      throw new Error('Ese cliente ya tiene un bono de ' + cantidad_(valor, tipo) + ' (' + datos[i][0] + '). Si quieres reenviarlo usa reenviarBono_("' + datos[i][0] + '").');
    }
  }
  const codigo = 'LS-BONO-' + codigoAzar_(8);
  sh.appendRow([codigo, nombre, email, valor, valor, new Date(), '', '', tipo]);
  enviarBono_(codigo, nombre, email, valor, tipo);
  avisarBono_(codigo, nombre, email, valor, tipo);
}

/** Corre cada 5 minutos (desde revisarCorreosWompi): crea los bonos escritos a mano en la hoja. */
function crearBonosPendientes() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(BONOS_HOJA);
  if (!sh || sh.getLastRow() < 2) return;
  hojaBonos_(); // asegura la columna Tipo
  const d = sh.getRange(2, 1, sh.getLastRow() - 1, 9).getValues();
  d.forEach(function (r, i) {
    if (r[0] || !r[1] || !r[2]) return;
    const fila = i + 2, email = String(r[2]).trim(), tipo = tipoBono_(r[8]);
    const valor = Math.round(Number(String(r[3]).replace(/[$.\s]/g, '').replace(',', '.')));
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !(valor > 0)) {
      sh.getRange(fila, 8).setValue('REVISAR: correo o valor no válido');
      return;
    }
    const codigo = 'LS-BONO-' + codigoAzar_(8);
    sh.getRange(fila, 1, 1, 9).setValues([[codigo, String(r[1]).trim(), email, valor, valor, new Date(), '', '', tipo]]);
    try {
      enviarBono_(codigo, String(r[1]).trim(), email, valor, tipo);
      avisarBono_(codigo, String(r[1]).trim(), email, valor, tipo);
    } catch (err) {
      sh.getRange(fila, 8).setValue('REVISAR: no se pudo enviar el correo (' + err + '). Usa reenviarBono_("' + codigo + '").');
    }
  });
}

function avisarBono_(codigo, nombre, email, valor, tipo) {
  avisar_('Bono creado: ' + nombre, nombre + ' (' + email + ') tiene un bono de ' + cantidad_(valor, tipo) + '.\nCódigo: ' + codigo + '\nLink: ' + BONO_URL + codigo);
  Logger.log('Bono ' + codigo + ' enviado a ' + email);
}

function tipoBono_(t) { return /beb/i.test(String(t || '')) ? 'BEBIDAS' : 'PESOS'; }
function cantidad_(n, tipo) { return tipo === 'BEBIDAS' ? n + (n === 1 ? ' bebida' : ' bebidas') : '$' + formato_(n); }

/** Vuelve a mandar el correo de un bono que ya existe. */
function reenviarBono_(codigo) {
  const f = buscarBono_(codigo);
  if (!f) throw new Error('No existe el bono ' + codigo);
  enviarBono_(f.codigo, f.nombre, f.email, f.valor, f.tipo);
}

function enviarBono_(codigo, nombre, email, valor, tipo) {
  tipo = tipoBono_(tipo);
  const beb = tipo === 'BEBIDAS', cant = cantidad_(valor, tipo);
  const qr = UrlFetchApp.fetch('https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=10&data=' + encodeURIComponent(BONO_URL + codigo))
    .getBlob().setName('Bono-' + codigo + '.png');
  const TIT = "font-family:'Bebas Neue',Arial,sans-serif;", TXT = "font-family:'Bebas Neue',Arial,sans-serif;";
  const html =
    '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>' +
    '<body style="margin:0;padding:0;background:#0B0618;"><div style="background:#0B0618;padding:30px 12px;color:#FDF4E8;">' +
    '<table role="presentation" width="100%" style="max-width:520px;margin:0 auto;border-collapse:collapse;">' +
    '<tr><td style="height:6px;background:#FF8C28;background:linear-gradient(90deg,#FF8C28,#FF4FA3,#3F8CFF);"></td></tr>' +
    '<tr><td style="text-align:center;padding:26px 0 6px;' + TIT + 'font-size:44px;letter-spacing:3px;">LAST SUMMER <span style="color:#FF9A3C;">2016</span></td></tr>' +
    '<tr><td style="text-align:center;padding:0 0 22px;' + TXT + 'font-size:15px;letter-spacing:3px;color:#C3B8D9;">' + esc_(FECHA_CORTA) + ' · TEATRO REPUBLIK · BOGOTÁ</td></tr>' +
    '<tr><td style="background:#140B2A;border:1px solid #2B2148;border-radius:16px;padding:24px 22px;text-align:center;">' +
    '<p style="margin:0 0 4px;' + TIT + 'font-size:16px;letter-spacing:3px;color:#FF9A3C;">' + (beb ? 'COMBO DE BEBIDAS' : 'BONO DE CONSUMO') + '</p>' +
    '<p style="margin:0 0 6px;' + TIT + 'font-size:32px;color:#FDF4E8;">¡HOLA, ' + esc_(nombre).toUpperCase() + '!</p>' +
    '<p style="margin:0 0 16px;' + TIT + 'font-size:60px;line-height:1;color:#FDF4E8;">' + cant.toUpperCase() + '</p>' +
    '<p style="margin:0 0 18px;font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#C3B8D9;">' + (beb
      ? 'Muestra este QR en el <strong style="color:#FDF4E8;">bar</strong> y reclama tus ' + cant + ' gratis del combo. Las puedes pedir de a una o varias a la vez durante la noche.'
      : 'Muestra este QR en el <strong style="color:#FDF4E8;">bar</strong> y te descuentan lo que pidas hasta completar ' + cant + '. Lo puedes usar en varias compras durante la noche.') + '</p>' +
    '<img src="cid:qr" width="260" height="260" alt="QR del bono" style="display:block;margin:0 auto 12px;background:#fff;border-radius:12px;">' +
    '<p style="margin:0 0 4px;font-family:monospace;font-size:14px;color:#C3B8D9;">' + codigo + '</p>' +
    '<p style="margin:14px 0 0;font-family:Arial,sans-serif;font-size:13px;line-height:1.5;color:#7C7590;">Este bono es aparte de tu boleta de entrada. No lo compartas: el saldo que se use ya no vuelve.</p>' +
    '</td></tr>' +
    '<tr><td style="text-align:center;padding:22px 0 0;' + TXT + 'font-size:13px;letter-spacing:3px;color:#7C7590;">FAN TRIBUTE · WHATSAPP 316 108 8178</td></tr>' +
    '</table></div></body></html>';
  GmailApp.sendEmail(email, (beb ? 'Tus ' + cant + ' gratis · ' : 'Tu bono de consumo · ') + EVENTO + (beb ? '' : ' · ' + cant),
    'Hola ' + nombre + ', tu ' + (beb ? 'combo de ' : 'bono de consumo de ') + cant + ' para ' + EVENTO + ': ' + BONO_URL + codigo + ' (muestra el QR adjunto en el bar).',
    { htmlBody: html, inlineImages: { qr: qr }, attachments: [qr.copyBlob()], name: 'Fan Tribute', replyTo: AVISO_EMAIL });
}

/** Web: { action:'bono', op:'ver'|'usar', codigo, monto?, pin? } */
function bono_(b) {
  const codigo = String(b.codigo || '').trim().toUpperCase();
  if (!/^LS-BONO-[A-Z0-9]{8}$/.test(codigo)) return { ok: false, status: 'codigo_invalido' };
  if (b.op === 'ver') {
    const f = buscarBono_(codigo);
    return f ? { ok: true, status: 'ok', nombre: f.nombre, valor: f.valor, saldo: f.saldo, movimientos: f.movs, tipo: f.tipo } : { ok: false, status: 'no_encontrado' };
  }
  if (b.op !== 'usar') return { ok: false, status: 'accion_desconocida' };
  const real = PropertiesService.getScriptProperties().getProperty('STAFF_PIN');
  if (!real) return { ok: false, status: 'pin_sin_configurar' };
  if (String(b.pin || '') !== real) return { ok: false, status: 'pin_invalido' };
  const monto = Math.round(Number(b.monto));
  if (!(monto > 0)) return { ok: false, status: 'monto_invalido' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const f = buscarBono_(codigo);
    if (!f) return { ok: false, status: 'no_encontrado' };
    if (monto > f.saldo) return { ok: false, status: 'saldo_insuficiente', saldo: f.saldo, nombre: f.nombre, tipo: f.tipo };
    const nuevo = f.saldo - monto, ahora = new Date();
    const linea = Utilities.formatDate(ahora, 'America/Bogota', 'dd/MM HH:mm') + ' -' + cantidad_(monto, f.tipo);
    const movs = f.movs ? f.movs + '\n' + linea : linea;
    f.sh.getRange(f.fila, 5).setValue(nuevo);
    f.sh.getRange(f.fila, 7, 1, 2).setValues([[ahora, movs]]);
    return { ok: true, status: 'descontado', nombre: f.nombre, valor: f.valor, monto: monto, saldo: nuevo, movimientos: movs, tipo: f.tipo };
  } finally {
    lock.releaseLock();
  }
}

function buscarBono_(codigo) {
  const sh = hojaBonos_();
  const d = sh.getDataRange().getValues();
  for (let i = 1; i < d.length; i++) {
    if (String(d[i][0]).toUpperCase() === codigo.toUpperCase()) {
      return { sh: sh, fila: i + 1, codigo: d[i][0], nombre: d[i][1], email: d[i][2], valor: Number(d[i][3]), saldo: Number(d[i][4]), movs: String(d[i][7] || ''), tipo: tipoBono_(d[i][8]) };
    }
  }
  return null;
}

function hojaBonos_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(BONOS_HOJA);
  if (!sh) {
    sh = ss.insertSheet(BONOS_HOJA);
    sh.getRange(1, 1, 1, BONOS_HEADERS.length).setValues([BONOS_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (sh.getRange(1, 9).getValue() !== 'Tipo') {
    sh.getRange(1, 9).setValue('Tipo').setFontWeight('bold');
  }
  return sh;
}

function codigoAzar_(n) {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < n; i++) s += abc.charAt(Math.floor(Math.random() * abc.length));
  return s;
}
