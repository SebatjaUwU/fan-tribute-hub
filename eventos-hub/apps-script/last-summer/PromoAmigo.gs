/**
 * PROMO "TRAE A UN AMIGO" · Last Summer 2016
 * Quien ya compró boleta puede invitar amigos a $30.000 cada uno (incluye $20.000 de consumo),
 * solo el viernes 18 y el sábado 19 de diciembre.
 *
 * 1. Pega aquí abajo los códigos de los 5 links de Wompi (lo que va después de checkout.wompi.co/l/).
 * 2. Ejecuta enviarPromoAmigo UNA vez: manda el correo a los compradores que alcance la cuota
 *    de hoy y deja programado que siga solo cada hora hasta terminar (se apaga el 19 a medianoche).
 * Los pagos de estos links los procesa el lector de Wompi como boletas "Amigo" (código LS-XXX-AMG-0001).
 */
const LINKS_AMIGO = {
  1: '',   // $30.000  · 1 amigo
  2: '',   // $60.000  · 2 amigos
  3: '',   // $90.000  · 3 amigos
  4: '',   // $120.000 · 4 amigos
  5: ''    // $150.000 · 5 amigos
};
const PROMO_AMIGO_HASTA = new Date('2026-12-20T05:00:00Z');   // sáb 19 dic, 11:59 p. m. en Bogotá
const PROMO_AMIGO_HOJA = 'Promo amigo enviados';
const PROMO_AMIGO_RESERVA = 25;                                 // correos que se guardan para las boletas que se vendan

function enviarPromoAmigo() {
  const faltan = Object.keys(LINKS_AMIGO).filter(function (n) { return !LINKS_AMIGO[n]; });
  if (faltan.length) throw new Error('Faltan los links de Wompi para: ' + faltan.join(', ') + ' amigo(s). Pégalos en LINKS_AMIGO.');
  if (new Date() > PROMO_AMIGO_HASTA) { quitarDisparadorAmigo_(); Logger.log('La promo ya terminó.'); return; }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let reg = ss.getSheetByName(PROMO_AMIGO_HOJA);
  if (!reg) { reg = ss.insertSheet(PROMO_AMIGO_HOJA); reg.appendRow(['Correo', 'Nombre', 'Enviado']); reg.setFrozenRows(1); }
  const ya = {};
  reg.getDataRange().getValues().slice(1).forEach(function (r) { ya[String(r[0]).toLowerCase()] = true; });
  const noEnviar = {};
  const baja = ss.getSheetByName('Promo LS no enviar');
  if (baja) baja.getDataRange().getValues().forEach(function (r) { r.forEach(function (c) { if (/@/.test(c)) noEnviar[String(c).trim().toLowerCase()] = true; }); });

  // Compradores: una vez por correo, sin anuladas, sin amigos (ellos no invitan).
  const data = hoja_().getDataRange().getValues();
  const lista = [], vistos = {};
  for (let i = 1; i < data.length; i++) {
    const email = String(data[i][8] || '').trim().toLowerCase(), key = keyDeTipo_(data[i][2]);
    if (!data[i][4] || !/@/.test(email) || key === 'AMG' || String(data[i][11]).toUpperCase() === 'ANULADA') continue;
    if (vistos[email] || ya[email] || noEnviar[email]) continue;
    vistos[email] = true;
    lista.push({ email: email, nombre: String(data[i][7] || '').trim() });
  }

  const cupo = Math.max(0, MailApp.getRemainingDailyQuota() - PROMO_AMIGO_RESERVA);
  let enviados = 0;
  for (let k = 0; k < lista.length && enviados < cupo; k++) {
    try {
      correoPromoAmigo_(lista[k].email, lista[k].nombre);
      reg.appendRow([lista[k].email, lista[k].nombre, new Date()]);
      enviados++;
    } catch (err) { Logger.log('No salió a ' + lista[k].email + ': ' + err); }
  }
  const quedan = lista.length - enviados;
  Logger.log('Promo amigo: ' + enviados + ' enviados, faltan ' + quedan + '.');
  if (quedan > 0) asegurarDisparadorAmigo_(); else quitarDisparadorAmigo_();
}

function correoPromoAmigo_(email, nombre) {
  const primer = (nombre.split(/\s+/)[0] || '').toLowerCase().replace(/^./, function (c) { return c.toUpperCase(); });
  const link = function (n) { return 'https://checkout.wompi.co/l/' + LINKS_AMIGO[n]; };
  const boton = function (n) {
    return '<td style="padding:4px;"><a href="' + link(n) + '" style="display:block;padding:12px 6px;border-radius:10px;background:' + (n === 1 ? '#FF7A6B' : '#241640') +
      ';color:#FDF4E8;text-decoration:none;text-align:center;font-family:Arial,sans-serif;font-size:14px;font-weight:bold;">' + n + (n === 1 ? ' amigo' : ' amigos') +
      '<br><span style="font-weight:normal;font-size:12px;">$' + formato_(30000 * n) + '</span></a></td>';
  };
  const html =
    '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>' +
    '<body style="margin:0;padding:0;background:#0B0618;"><div style="background:#0B0618;padding:30px 12px;color:#FDF4E8;">' +
    '<table role="presentation" width="100%" style="max-width:520px;margin:0 auto;border-collapse:collapse;">' +
    '<tr><td style="height:6px;background:#FF8C28;background:linear-gradient(90deg,#FF8C28,#FF4FA3,#3F8CFF);"></td></tr>' +
    '<tr><td style="text-align:center;padding:26px 0 4px;font-family:\'Bebas Neue\',Arial,sans-serif;font-size:44px;letter-spacing:3px;">LAST SUMMER <span style="color:#FF9A3C;">2016</span></td></tr>' +
    '<tr><td style="text-align:center;padding:0 0 22px;font-family:Arial,sans-serif;font-size:13px;letter-spacing:2px;color:#C3B8D9;">SÁBADO 19 DE DICIEMBRE · TEATRO REPUBLIK · BOGOTÁ</td></tr>' +
    '<tr><td style="background:#140B2A;border:1px solid #2B2148;border-radius:16px;padding:24px 20px;text-align:center;">' +
    '<p style="margin:0 0 6px;font-family:Arial,sans-serif;font-size:13px;letter-spacing:3px;color:#FF9A3C;font-weight:bold;">SOLO PARA QUIENES YA TIENEN BOLETA</p>' +
    '<p style="margin:0 0 10px;font-family:\'Bebas Neue\',Arial,sans-serif;font-size:36px;line-height:1.05;">' + (primer ? esc_(primer).toUpperCase() + ', ' : '') + 'TRAE A TU PARCHE</p>' +
    '<p style="margin:0 0 4px;font-family:\'Bebas Neue\',Arial,sans-serif;font-size:64px;line-height:1;color:#FF7A6B;">$30.000</p>' +
    '<p style="margin:0 0 16px;font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#C3B8D9;">por cada amigo que invites, con <strong style="color:#FDF4E8;">$20.000 de consumo incluido</strong>. En taquilla la entrada cuesta más.</p>' +
    '<p style="margin:0 0 10px;font-family:Arial,sans-serif;font-size:14px;color:#FDF4E8;font-weight:bold;">¿Cuántos amigos vas a llevar?</p>' +
    '<table role="presentation" width="100%" style="border-collapse:collapse;"><tr>' + boton(1) + boton(2) + boton(3) + '</tr></table>' +
    '<table role="presentation" width="68%" style="border-collapse:collapse;margin:0 auto;"><tr>' + boton(4) + boton(5) + '</tr></table>' +
    '<p style="margin:16px 0 0;font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#C3B8D9;">Pagas con Wompi y en unos minutos te llegan a este correo los QR de tus amigos para que se los reenvíes. <strong style="color:#FDF4E8;">Solo hoy y mañana.</strong></p>' +
    '</td></tr>' +
    '<tr><td style="text-align:center;padding:20px 8px 0;font-family:Arial,sans-serif;font-size:12px;line-height:1.6;color:#7C7590;">Te escribimos porque compraste boleta para Last Summer 2016. Si no quieres más correos, responde BAJA.<br>Fan Tribute · WhatsApp 316 108 8178 · Evento tributo, +18, artistas no presentes.</td></tr>' +
    '</table></div></body></html>';
  const texto = 'Hola ' + (primer || '') + ', como ya tienes boleta para Last Summer 2016, puedes invitar amigos a $30.000 cada uno (incluye $20.000 de consumo), solo hoy y mañana.\n\n' +
    [1, 2, 3, 4, 5].map(function (n) { return n + (n === 1 ? ' amigo' : ' amigos') + ' ($' + formato_(30000 * n) + '): ' + link(n); }).join('\n') +
    '\n\nLos QR de tus amigos te llegan a este correo para que se los reenvíes.';
  GmailApp.sendEmail(email, 'Trae a un amigo a Last Summer por $30.000 · solo hoy y mañana', texto, { htmlBody: html, name: 'Fan Tribute', replyTo: AVISO_EMAIL });
}

function asegurarDisparadorAmigo_() {
  if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'enviarPromoAmigo'; })) {
    ScriptApp.newTrigger('enviarPromoAmigo').timeBased().everyHours(1).create();
  }
}
function quitarDisparadorAmigo_() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'enviarPromoAmigo') ScriptApp.deleteTrigger(t); });
}
