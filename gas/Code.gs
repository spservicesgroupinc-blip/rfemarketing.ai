/**
 * BrandPilot — Google Apps Script Backend (Code.gs)
 *
 * Database: Google Sheets (BrandBrain, KnowledgeDocs, ChatSessions, GeneratedContent)
 * File Storage: Google Drive folder ("BrandPilot_KnowledgeBase")
 * AI Gateway: OpenRouter (https://openrouter.ai/api/v1/chat/completions)
 *
 * SETUP:
 * 1. Open Extensions -> Apps Script from a Google Sheet (or script.new).
 * 2. Paste this entire file into Code.gs and save.
 * 3. (Optional) Only if routing AI calls through GAS instead of the app's Server Secret,
 *    add OPENROUTER_API_KEY in Project Settings -> Script Properties.
 * 4. Deploy -> New deployment -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Paste the Web App URL into BrandPilot Settings -> Connection & Models.
 */

var FOLDER_NAME = 'BrandPilot_KnowledgeBase';
var OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

var SHEET_SCHEMAS = {
  BrandBrain: [
    'id',
    'name',
    'mission',
    'toneAdjectivesJson',
    'neverSayWordsJson',
    'positioningStatement',
    'audiencePersona',
    'productTruthSheet',
    'contentPillarsJson',
    'visualStyle',
    'goldStandardExamples',
    'updatedAt'
  ],
  KnowledgeDocs: [
    'id',
    'driveFileId',
    'filename',
    'mimeType',
    'extractedText',
    'createdAt'
  ],
  ChatSessions: [
    'id',
    'title',
    'contentType',
    'funnelStage',
    'starred',
    'messagesJson',
    'createdAt',
    'updatedAt'
  ],
  GeneratedContent: [
    'id',
    'sessionId',
    'type',
    'topic',
    'funnelStage',
    'contentJson',
    'modelUsed',
    'criticScore',
    'rating',
    'createdAt'
  ]
};

/**
 * CORS-safe POST handler.
 * Frontend sends POST with Content-Type: text/plain;charset=utf-8 and JSON string body
 * so browsers skip OPTIONS preflight requests.
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: 'Missing request payload.' });
    }

    var payload = JSON.parse(e.postData.contents);
    var props = PropertiesService.getScriptProperties();

    var action = payload.action;
    switch (action) {
      case 'ping':
        return jsonResponse({
          ok: true,
          message: 'Connected to BrandPilot GAS backend.',
          hasOpenRouterKey: Boolean(props.getProperty('OPENROUTER_API_KEY'))
        });

      case 'init':
        return jsonResponse(handleInit());

      case 'get_state':
        return jsonResponse(handleGetState());

      case 'save_brand_brain':
        return jsonResponse(handleSaveBrandBrain(payload.brandBrain));

      case 'upload_doc':
        return jsonResponse(handleUploadDoc(payload.doc));

      case 'delete_doc':
        return jsonResponse(handleDeleteDoc(payload.id));

      case 'save_session':
        return jsonResponse(handleSaveSession(payload.session));

      case 'delete_session':
        return jsonResponse(handleDeleteSession(payload.id));

      case 'save_content':
        return jsonResponse(handleSaveContent(payload.record));

      case 'rate_content':
        return jsonResponse(handleRateContent(payload.id, payload.rating));

      case 'pipeline_hooks':
      case 'pipeline_script':
      case 'pipeline_critic':
        return jsonResponse(handlePipelineStage(action, payload));

      default:
        return jsonResponse({ ok: false, error: 'Unknown action: ' + action });
    }
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}

function doGet() {
  return jsonResponse({
    ok: true,
    service: 'BrandPilot GAS Web App',
    hint: 'Send POST requests with Content-Type: text/plain;charset=utf-8'
  });
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ===========================
 * SPREADSHEET & DRIVE SETUP
 * =========================== */

function getOrCreateSpreadsheet() {
  var active = null;
  try {
    active = SpreadsheetApp.getActiveSpreadsheet();
  } catch (err) {
    active = null;
  }
  if (active) {
    return active;
  }

  var props = PropertiesService.getScriptProperties();
  var savedId = props.getProperty('SPREADSHEET_ID');
  if (savedId) {
    try {
      return SpreadsheetApp.openById(savedId);
    } catch (err) {
      // Fall through to create a fresh spreadsheet if deleted
    }
  }

  var created = SpreadsheetApp.create('BrandPilot Database');
  props.setProperty('SPREADSHEET_ID', created.getId());
  return created;
}

function ensureSheetHeaders(ss, sheetName, headers) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getOrCreateDriveFolder() {
  var props = PropertiesService.getScriptProperties();
  var savedFolderId = props.getProperty('KB_FOLDER_ID');
  if (savedFolderId) {
    try {
      var existing = DriveApp.getFolderById(savedFolderId);
      if (!existing.isTrashed()) {
        return existing;
      }
    } catch (err) {
      // Recreate below
    }
  }

  var iter = DriveApp.getFoldersByName(FOLDER_NAME);
  var folder = iter.hasNext() ? iter.next() : DriveApp.createFolder(FOLDER_NAME);
  props.setProperty('KB_FOLDER_ID', folder.getId());
  return folder;
}

function handleInit() {
  var ss = getOrCreateSpreadsheet();
  var names = Object.keys(SHEET_SCHEMAS);
  for (var i = 0; i < names.length; i++) {
    ensureSheetHeaders(ss, names[i], SHEET_SCHEMAS[names[i]]);
  }
  var folder = getOrCreateDriveFolder();
  return {
    ok: true,
    spreadsheetId: ss.getId(),
    spreadsheetUrl: ss.getUrl(),
    folderId: folder.getId(),
    folderName: folder.getName()
  };
}

/* ===========================
 * STATE READ / WRITE HELPERS
 * =========================== */

function readSheetObjects(ss, sheetName) {
  var headers = SHEET_SCHEMAS[sheetName];
  var sheet = ensureSheetHeaders(ss, sheetName, headers);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  var rows = [];
  for (var r = 0; r < values.length; r++) {
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      obj[headers[c]] = values[r][c];
    }
    rows.push(obj);
  }
  return rows;
}

function upsertRowById(ss, sheetName, id, rowValues) {
  var headers = SHEET_SCHEMAS[sheetName];
  var sheet = ensureSheetHeaders(ss, sheetName, headers);
  var lastRow = sheet.getLastRow();

  if (lastRow > 1) {
    var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(id)) {
        sheet.getRange(i + 2, 1, 1, headers.length).setValues([rowValues]);
        return;
      }
    }
  }
  sheet.appendRow(rowValues);
}

function deleteRowById(ss, sheetName, id) {
  var headers = SHEET_SCHEMAS[sheetName];
  var sheet = ensureSheetHeaders(ss, sheetName, headers);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return null;

  var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0]) === String(id)) {
      var removed = {};
      for (var c = 0; c < headers.length; c++) {
        removed[headers[c]] = values[i][c];
      }
      sheet.deleteRow(i + 2);
      return removed;
    }
  }
  return null;
}

function safeJsonParse(str, fallback) {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch (err) {
    return fallback;
  }
}

function handleGetState() {
  var ss = getOrCreateSpreadsheet();

  var brainRows = readSheetObjects(ss, 'BrandBrain');
  var brandBrain = null;
  if (brainRows.length > 0) {
    var b = brainRows[brainRows.length - 1];
    brandBrain = {
      id: String(b.id || 'default'),
      name: String(b.name || ''),
      mission: String(b.mission || ''),
      toneAdjectives: safeJsonParse(b.toneAdjectivesJson, []),
      neverSayWords: safeJsonParse(b.neverSayWordsJson, []),
      positioningStatement: String(b.positioningStatement || ''),
      audiencePersona: String(b.audiencePersona || ''),
      productTruthSheet: String(b.productTruthSheet || ''),
      contentPillars: safeJsonParse(b.contentPillarsJson, []),
      visualStyle: String(b.visualStyle || ''),
      goldStandardExamples: String(b.goldStandardExamples || ''),
      updatedAt: String(b.updatedAt || new Date().toISOString())
    };
  }

  var docRows = readSheetObjects(ss, 'KnowledgeDocs');
  var knowledgeDocs = docRows.map(function (d) {
    return {
      id: String(d.id),
      driveFileId: String(d.driveFileId || ''),
      filename: String(d.filename || ''),
      mimeType: String(d.mimeType || 'text/plain'),
      extractedText: String(d.extractedText || ''),
      createdAt: String(d.createdAt || '')
    };
  });

  var sessionRows = readSheetObjects(ss, 'ChatSessions');
  var sessions = sessionRows.map(function (s) {
    return {
      id: String(s.id),
      title: String(s.title || 'Untitled Chat'),
      contentType: String(s.contentType || 'reel'),
      funnelStage: String(s.funnelStage || 'awareness'),
      starred: s.starred === true || String(s.starred).toLowerCase() === 'true',
      messages: safeJsonParse(s.messagesJson, []),
      createdAt: String(s.createdAt || ''),
      updatedAt: String(s.updatedAt || '')
    };
  });

  return {
    ok: true,
    brandBrain: brandBrain,
    knowledgeDocs: knowledgeDocs,
    sessions: sessions
  };
}

function handleSaveBrandBrain(b) {
  if (!b || !b.name) {
    return { ok: false, error: 'Brand Brain payload requires a brand name.' };
  }
  var ss = getOrCreateSpreadsheet();
  var now = new Date().toISOString();
  var id = b.id || 'primary';
  upsertRowById(ss, 'BrandBrain', id, [
    id,
    b.name || '',
    b.mission || '',
    JSON.stringify(b.toneAdjectives || []),
    JSON.stringify(b.neverSayWords || []),
    b.positioningStatement || '',
    b.audiencePersona || '',
    b.productTruthSheet || '',
    JSON.stringify(b.contentPillars || []),
    b.visualStyle || '',
    b.goldStandardExamples || '',
    now
  ]);
  return { ok: true, updatedAt: now };
}

/* ===========================
 * GOOGLE DRIVE KNOWLEDGE DOCS
 * =========================== */

function handleUploadDoc(doc) {
  if (!doc || !doc.filename) {
    return { ok: false, error: 'Missing document filename.' };
  }

  var ss = getOrCreateSpreadsheet();
  var folder = getOrCreateDriveFolder();
  var id = doc.id || Utilities.getUuid();
  var filename = String(doc.filename);
  var mimeType = String(doc.mimeType || 'text/plain');
  var extractedText = String(doc.extractedText || '');
  var driveFileId = '';

  if (doc.base64Content) {
    var bytes = Utilities.base64Decode(doc.base64Content);
    var blob = Utilities.newBlob(bytes, mimeType, filename);
    var file = folder.createFile(blob);
    driveFileId = file.getId();

    if (!extractedText) {
      if (mimeType === 'text/plain' || mimeType === 'text/markdown' || /\.(txt|md)$/i.test(filename)) {
        extractedText = blob.getDataAsString('UTF-8');
      } else {
        extractedText = tryExtractWithDriveConversion(blob, filename);
      }
    }
  } else if (extractedText) {
    var textBlob = Utilities.newBlob(extractedText, 'text/plain', filename);
    var savedFile = folder.createFile(textBlob);
    driveFileId = savedFile.getId();
  }

  var createdAt = doc.createdAt || new Date().toISOString();
  upsertRowById(ss, 'KnowledgeDocs', id, [
    id,
    driveFileId,
    filename,
    mimeType,
    extractedText,
    createdAt
  ]);

  return {
    ok: true,
    doc: {
      id: id,
      driveFileId: driveFileId,
      filename: filename,
      mimeType: mimeType,
      extractedText: extractedText,
      createdAt: createdAt
    }
  };
}

/**
 * Attempts PDF/DOCX -> Google Doc text extraction via Drive Advanced Service (if enabled).
 * Falls back gracefully with empty string so client-extracted or pasted text is preserved.
 */
function tryExtractWithDriveConversion(blob, filename) {
  try {
    if (typeof Drive !== 'undefined' && Drive.Files) {
      var tempDoc = null;
      if (typeof Drive.Files.create === 'function') {
        // Drive API v3
        tempDoc = Drive.Files.create(
          { name: filename + '_tmp', mimeType: 'application/vnd.google-apps.document' },
          blob
        );
      } else if (typeof Drive.Files.insert === 'function') {
        // Drive API v2
        tempDoc = Drive.Files.insert(
          { title: filename + '_tmp', mimeType: 'application/vnd.google-apps.document' },
          blob,
          { convert: true }
        );
      }
      if (tempDoc && tempDoc.id) {
        var text = DocumentApp.openById(tempDoc.id).getBody().getText();
        DriveApp.getFileById(tempDoc.id).setTrashed(true);
        return text || '';
      }
    }
  } catch (err) {
    // Graceful fallback when Drive Advanced Service is not enabled
  }
  return '';
}

function handleDeleteDoc(id) {
  if (!id) return { ok: false, error: 'Missing document id.' };
  var ss = getOrCreateSpreadsheet();
  var removed = deleteRowById(ss, 'KnowledgeDocs', id);
  if (removed && removed.driveFileId) {
    try {
      DriveApp.getFileById(String(removed.driveFileId)).setTrashed(true);
    } catch (err) {
      // Ignore if file already trashed or inaccessible
    }
  }
  return { ok: true, deletedId: id };
}

/* ===========================
 * SESSIONS & GENERATED CONTENT
 * =========================== */

function handleSaveSession(session) {
  if (!session || !session.id) {
    return { ok: false, error: 'Invalid session payload.' };
  }
  var ss = getOrCreateSpreadsheet();
  var now = new Date().toISOString();
  upsertRowById(ss, 'ChatSessions', session.id, [
    session.id,
    session.title || 'Untitled Chat',
    session.contentType || 'reel',
    session.funnelStage || 'awareness',
    Boolean(session.starred),
    JSON.stringify(session.messages || []),
    session.createdAt || now,
    now
  ]);
  return { ok: true, updatedAt: now };
}

function handleDeleteSession(id) {
  if (!id) return { ok: false, error: 'Missing session id.' };
  var ss = getOrCreateSpreadsheet();
  deleteRowById(ss, 'ChatSessions', id);
  return { ok: true, deletedId: id };
}

function handleSaveContent(record) {
  if (!record || !record.id) {
    return { ok: false, error: 'Invalid content record.' };
  }
  var ss = getOrCreateSpreadsheet();
  var now = record.createdAt || new Date().toISOString();
  upsertRowById(ss, 'GeneratedContent', record.id, [
    record.id,
    record.sessionId || '',
    record.type || 'reel',
    record.topic || '',
    record.funnelStage || 'awareness',
    JSON.stringify(record.content || {}),
    record.modelUsed || '',
    record.criticScore || 0,
    record.rating || '',
    now
  ]);
  return { ok: true, id: record.id };
}

function handleRateContent(id, rating) {
  if (!id) return { ok: false, error: 'Missing content id.' };
  var ss = getOrCreateSpreadsheet();
  var headers = SHEET_SCHEMAS.GeneratedContent;
  var sheet = ensureSheetHeaders(ss, 'GeneratedContent', headers);
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(id)) {
        sheet.getRange(i + 2, 9).setValue(rating || '');
        return { ok: true };
      }
    }
  }
  return { ok: true };
}

/* ===========================
 * OPENROUTER PROXY
 * =========================== */

function handlePipelineStage(action, payload) {
  var props = PropertiesService.getScriptProperties();
  var apiKey = props.getProperty('OPENROUTER_API_KEY');
  if (!apiKey) {
    return {
      ok: false,
      status: 401,
      error: 'OPENROUTER_API_KEY is missing in Apps Script Project Settings -> Script Properties.'
    };
  }

  var model = payload.model || (action === 'pipeline_hooks' ? 'google/gemini-2.5-flash' : 'anthropic/claude-sonnet-4.5');
  var messages = [];
  if (payload.systemPrompt) {
    messages.push({ role: 'system', content: String(payload.systemPrompt) });
  }
  messages.push({ role: 'user', content: String(payload.userPrompt || '') });

  var requestBody = {
    model: model,
    messages: messages,
    temperature: action === 'pipeline_critic' ? 0.2 : 0.7
  };

  if (payload.expectJson) {
    requestBody.response_format = { type: 'json_object' };
  }

  var response = UrlFetchApp.fetch(OPENROUTER_ENDPOINT, {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    headers: {
      Authorization: 'Bearer ' + apiKey,
      'HTTP-Referer': 'https://brandpilot.app',
      'X-Title': 'BrandPilot'
    },
    payload: JSON.stringify(requestBody)
  });

  var code = response.getResponseCode();
  var text = response.getContentText();

  if (code < 200 || code >= 300) {
    var parsedErr = safeJsonParse(text, {});
    var detail = (parsedErr.error && parsedErr.error.message) ? parsedErr.error.message : text;
    var friendly = 'OpenRouter HTTP ' + code + ': ' + detail;
    if (code === 401) {
      friendly = 'OpenRouter 401 Unauthorized: Check OPENROUTER_API_KEY in Script Properties.';
    } else if (code === 429) {
      friendly = 'OpenRouter 429 Rate Limit: Too many requests or insufficient credits.';
    }
    return { ok: false, status: code, error: friendly };
  }

  var data = safeJsonParse(text, null);
  var content = data && data.choices && data.choices[0] && data.choices[0].message
    ? data.choices[0].message.content
    : '';

  return {
    ok: true,
    content: content,
    modelUsed: (data && data.model) ? data.model : model
  };
}
