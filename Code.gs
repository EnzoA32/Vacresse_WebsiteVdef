/**
 * FC Vacresse — mise à jour automatique du site depuis le Google Sheet.
 * Installation : Extensions > Apps Script > coller ce code > enregistrer > recharger le classeur.
 * Un menu « Site » apparaît. Étapes : (1) « Configurer le lien de mise à jour », (2) « Activer la mise à jour automatique ».
 */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Site')
    .addItem('Ajouter une photo dans la cellule sélectionnée', 'openUpload')
    .addItem('Mettre à jour maintenant', 'deployNow')
    .addSeparator()
    .addItem('Configurer le lien de mise à jour', 'setHook')
    .addItem('Activer la mise à jour automatique', 'enableAuto')
    .addItem('Désactiver la mise à jour automatique', 'disableAuto')
    .addToUi();
}

function setHook() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Lien de mise à jour (Deploy Hook Vercel)', 'Coller ici l\'URL du Deploy Hook :', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const url = r.getResponseText().trim();
  if (!/^https:\/\/api\.vercel\.com\/v1\/integrations\/deploy\//.test(url)) { ui.alert('Ce lien ne ressemble pas à un Deploy Hook Vercel.'); return; }
  PropertiesService.getScriptProperties().setProperty('HOOK', url);
  ui.alert('Lien enregistré.');
}

function deployNow() {
  const hook = PropertiesService.getScriptProperties().getProperty('HOOK');
  const ui = SpreadsheetApp.getUi();
  if (!hook) { ui.alert('Configurer d\'abord le lien de mise à jour (menu Site).'); return; }
  const res = UrlFetchApp.fetch(hook, { method: 'post', muteHttpExceptions: true });
  PropertiesService.getScriptProperties().deleteProperty('DIRTY');
  ui.alert(res.getResponseCode() < 300 ? 'Mise à jour lancée : le site sera à jour dans environ 2 minutes.' : 'Échec (code ' + res.getResponseCode() + ').');
}

// Marque le classeur comme modifié (déclencheur « à la modification »)
function markDirty() { PropertiesService.getScriptProperties().setProperty('DIRTY', '1'); }

// Toutes les 10 minutes : si quelque chose a changé, relance la construction du site
function flush() {
  const p = PropertiesService.getScriptProperties();
  const hook = p.getProperty('HOOK');
  if (!hook || !p.getProperty('DIRTY')) return;
  const res = UrlFetchApp.fetch(hook, { method: 'post', muteHttpExceptions: true });
  if (res.getResponseCode() < 300) p.deleteProperty('DIRTY');
}

function enableAuto() {
  disableAuto(true);
  ScriptApp.newTrigger('markDirty').forSpreadsheet(SpreadsheetApp.getActive()).onEdit().create();
  ScriptApp.newTrigger('flush').timeBased().everyMinutes(10).create();
  SpreadsheetApp.getUi().alert('Mise à jour automatique activée (au plus 10 minutes après une modification).');
}

function disableAuto(silent) {
  ScriptApp.getProjectTriggers().forEach(t => { if (['markDirty', 'flush'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  if (silent !== true) SpreadsheetApp.getUi().alert('Mise à jour automatique désactivée.');
}

// ---------- Envoi de photo : fichier → dossier Drive « Photos site » → lien dans la cellule sélectionnée ----------
function openUpload() {
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutputFromFile('Upload').setWidth(420).setHeight(260), 'Ajouter une photo');
}

function photoFolder_() {
  const p = PropertiesService.getScriptProperties();
  let id = p.getProperty('FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder('Photos site');
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  p.setProperty('FOLDER', f.getId());
  return f;
}

// Appelée depuis la fenêtre d'envoi
function saveImage(name, dataUrl) {
  const m = String(dataUrl).match(/^data:(image\/[\w.+-]+);base64,(.+)$/);
  if (!m) throw new Error('Fichier image non reconnu.');
  const file = photoFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], name));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const url = 'https://drive.google.com/file/d/' + file.getId() + '/view';
  SpreadsheetApp.getActiveRange().getCell(1, 1).setValue(url);
  return url;
}
