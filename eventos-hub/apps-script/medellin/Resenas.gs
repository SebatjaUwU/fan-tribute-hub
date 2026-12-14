// Archivo aparte en el mismo proyecto de Apps Script de Medellín (+ → Script → "Resenas").
// En Code.gs, dentro de doPost, va la línea:  case 'resena':    return json_(guardarResena_(body));

// ---------------------------------------------------------------- reseñas del evento
//
// La página resena-medellin.html manda las calificaciones y la tarjeta ya dibujada (JPG).
// Aquí se guarda una fila en la pestaña "Reseñas", la foto en la carpeta de Drive
// "Reseñas End of Summer Medellín" y llega un correo con la foto a AVISO_EMAIL
// (solo si quedan más de RESENA_RESERVA_CORREOS correos de cupo, para no gastar el
// cupo de los QR de Last Summer).

const RESENA_TAB = 'Reseñas';
const RESENA_CARPETA = 'Reseñas End of Summer Medellín';
const RESENA_RESERVA_CORREOS = 40;
const RESENA_ASPECTOS = ['musica', 'sonido', 'luces', 'lugar', 'ingreso', 'bar'];
const RESENA_HEADERS = ['Fecha', 'Nombre', 'Instagram', 'Boleta', 'General', 'Música', 'Sonido', 'Luces', 'Xero Club', 'Ingreso', 'Bar', '¿Volvería?', 'Comentario', 'Se puede publicar', 'Foto'];

function guardarResena_(b) {
  if (b.web) return { ok: true };                                // campo trampa: solo lo llenan los bots
  const estrella = function (v) { const n = parseInt(v, 10); return n >= 1 && n <= 5 ? n : ''; };
  const general = estrella(b.general);
  if (!general) return { ok: false, status: 'falta_calificacion' };
  const cache = CacheService.getScriptCache();
  const huella = 'res_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5,
    [b.nombre, b.comentario, b.general].join('|'))).slice(0, 20);
  if (cache.get(huella)) return { ok: true, repetida: true };   // doble toque en "Enviar"
  cache.put(huella, '1', 600);

  const nombre = limpiar_(b.nombre, 60) || 'Anónimo';
  const ig = limpiar_(b.instagram, 40).replace(/^@+/, '').replace(/[^\w.]/g, '');
  const comentario = limpiar_(b.comentario, 400);
  const notas = RESENA_ASPECTOS.map(function (k) { return estrella(b.aspectos && b.aspectos[k]); });

  let fotoUrl = '', blob = null;
  const m = String(b.imagen || '').match(/^data:image\/jpeg;base64,(.+)$/);
  if (m && m[1].length < 4e6) {
    blob = Utilities.newBlob(Utilities.base64Decode(m[1]), 'image/jpeg',
      'Reseña ' + Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HHmm') + ' ' + nombre + '.jpg');
    try { fotoUrl = carpetaResenas_().createFile(blob).getUrl(); } catch (err) { Logger.log('Drive: ' + err); }
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(RESENA_TAB);
  if (!sh) {
    sh = ss.insertSheet(RESENA_TAB);
    sh.getRange(1, 1, 1, RESENA_HEADERS.length).setValues([RESENA_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  sh.appendRow([new Date(), nombre, ig ? '@' + ig : '', limpiar_(b.boleta, 20), general].concat(notas)
    .concat([limpiar_(b.volveria, 10), comentario, b.publicar ? 'Sí' : 'No', fotoUrl]));

  if (blob && MailApp.getRemainingDailyQuota() > RESENA_RESERVA_CORREOS) {
    try {
      MailApp.sendEmail({
        to: AVISO_EMAIL,
        subject: 'Reseña Medellín: ' + general + '/5 · ' + nombre,
        body: nombre + (ig ? ' (@' + ig + ')' : '') + ' calificó End of Summer Medellín con ' + general + '/5.\n' +
          (comentario ? '"' + comentario + '"\n' : '') + '¿Se puede publicar?: ' + (b.publicar ? 'sí' : 'no') +
          '\n\nLa tarjeta va adjunta y queda en la carpeta de Drive "' + RESENA_CARPETA + '".',
        attachments: [blob], name: 'Reseñas Fan Tribute'
      });
    } catch (err) { Logger.log('Correo de reseña: ' + err); }
  }
  return { ok: true };
}

function carpetaResenas_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('RESENA_CARPETA_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const it = DriveApp.getFoldersByName(RESENA_CARPETA);
  const f = it.hasNext() ? it.next() : DriveApp.createFolder(RESENA_CARPETA);
  props.setProperty('RESENA_CARPETA_ID', f.getId());
  return f;
}

/** Para autorizar Drive desde el editor antes de publicar la página: ejecútala una vez. */
function probarResenas() {
  Logger.log('Carpeta de reseñas: ' + carpetaResenas_().getUrl());
  Logger.log('Cupo de correos hoy: ' + MailApp.getRemainingDailyQuota());
}
