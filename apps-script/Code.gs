// =====================================================
// 원자·이온 표상 연구용 웹앱 — Google Apps Script (v2)
// 웹앱(js/app.js)이 보낸 응답을 받아
//   · 글·선택 응답 → 이 스프레드시트의 'responses_v2' 시트에 한 줄씩
//   · 그림 → Google Drive '연구결과' 폴더 아래 문항별 폴더에 PNG로
// 저장합니다.
// 이 파일에는 시트 ID·폴더 ID 같은 비밀 값이 없습니다.
// =====================================================

// ----- 1. 이름 설정 (바꾸고 싶으면 여기만) -----
const SHEET_NAME = 'responses_v2'; // v1 시트('responses')와 섞이지 않게 새 시트 사용
const ROOT_FOLDER_NAME = '연구결과';

// 그림이 있는 문항 → [저장 키, 파일 이름에 붙일 문항 표시, 저장할 폴더 이름]
// 폴더는 문항 번호(1~4)마다 하나씩 생깁니다.
const IMAGE_ITEMS = [
  ['q1_atom_micro_open', 'Q1', 'q1 응답'],
  ['q2a_atom_molecule_micro', 'Q2A', 'q2 응답'],
  ['q2b_atom_molecule_symbolic', 'Q2B', 'q2 응답'],
  ['q2c_water_composition_link', 'Q2C', 'q2 응답'],
  ['q3a_lithium_ion_micro', 'Q3A', 'q3 응답'],
  ['q4a_ion_migration_macro', 'Q4A', 'q4 응답'],
  ['q4b_ion_migration_micro', 'Q4B', 'q4 응답'],
];

// 시트 열 순서: [열 제목, 웹앱이 보내는 키]
// 키 이름은 data/data.csv 의 key 열 + 접미사(_text, _image, _judge, _symbol1, _symbol2)와 같아야 합니다.
const COLUMNS = [
  ['저장시각', '__received_at'],
  ['응답코드', 'response_id'],
  ['참여동의', 'consent'],
  ['시작시각', 'started_at'],
  ['제출시각', 'submitted_at'],
  ['앱버전', 'app_version'],
  ['이름', 'student_name'],
  ['학교명', 'school_name'],
  ['학교급', 'school_level'],
  ['학년', 'grade'],
  ['반', 'class_no'],
  ['번호', 'student_no'],
  ['성별', 'gender'],
  ['사전A_학습경험', 'prior_learning'],
  ['사전B_자기평가', 'self_assessed_knowledge'],
  ['문항1_글', 'q1_atom_micro_open_text'],
  ['문항1_그림', 'q1_atom_micro_open_image'],
  ['문항2가_글', 'q2a_atom_molecule_micro_text'],
  ['문항2가_그림', 'q2a_atom_molecule_micro_image'],
  ['문항2나_글', 'q2b_atom_molecule_symbolic_text'],
  ['문항2나_그림', 'q2b_atom_molecule_symbolic_image'],
  ['문항2다_판단', 'q2c_water_composition_link_judge'],
  ['문항2다_글', 'q2c_water_composition_link_text'],
  ['문항2다_그림', 'q2c_water_composition_link_image'],
  ['문항3가_글', 'q3a_lithium_ion_micro_text'],
  ['문항3가_그림', 'q3a_lithium_ion_micro_image'],
  ['문항3나_원자기호', 'q3b_lithium_ion_symbolic_symbol1'],
  ['문항3나_이온기호', 'q3b_lithium_ion_symbolic_symbol2'],
  ['문항3나_글', 'q3b_lithium_ion_symbolic_text'],
  ['문항4가_글', 'q4a_ion_migration_macro_text'],
  ['문항4가_그림', 'q4a_ion_migration_macro_image'],
  ['문항4나_글', 'q4b_ion_migration_micro_text'],
  ['문항4나_그림', 'q4b_ion_migration_micro_image'],
];

// ----- 2. 응답 받기 -----
function doPost(e) {
  // 여러 학생이 동시에 제출해도 폴더가 두 번 만들어지거나 줄이 섞이지 않게 차례로 처리
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    const data = JSON.parse(e.postData.contents);
    const responseId = safeName(data.response_id) || 'NOCODE_' + Date.now();
    const stamp = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyMMdd_HHmmss');

    // 그림 저장 → 시트에는 그림 대신 파일 주소를 적음
    const root = getOrCreateFolder(ROOT_FOLDER_NAME);
    IMAGE_ITEMS.forEach(([key, tag, folderName]) => {
      const imageKey = key + '_image';
      if (!data[imageKey]) return;
      const folder = getOrCreateFolder(folderName, root);
      data[imageKey] = saveImage(data[imageKey], `${responseId}_${tag}_${stamp}.png`, folder);
    });

    data.__received_at = new Date();
    data.response_id = responseId;
    const sheet = getOrCreateSheet();
    sheet.appendRow(COLUMNS.map(([, key]) => (data[key] === undefined ? '' : data[key])));

    return json({ result: 'success', response_id: responseId });
  } catch (err) {
    console.error(err);
    return json({ result: 'error', message: String(err && err.message) });
  } finally {
    lock.releaseLock();
  }
}

// 주소창으로 열었을 때 작동 여부만 확인
function doGet() {
  return json({ result: 'ok', message: '원자·이온 연구용 웹앱 저장 서버 (v2)' });
}

// ----- 3. 도우미 -----
function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(COLUMNS.map(([title]) => title));
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getOrCreateFolder(name, parent) {
  const base = parent || DriveApp;
  const folders = base.getFoldersByName(name);
  return folders.hasNext() ? folders.next() : base.createFolder(name);
}

// 그림 파일은 링크 공유를 켜지 않습니다 (연구자 계정에서만 열림)
function saveImage(dataUrl, fileName, folder) {
  const base64 = String(dataUrl).replace(/^data:image\/png;base64,/, '');
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), 'image/png', fileName);
  return folder.createFile(blob).getUrl();
}

// 파일 이름에 쓸 수 없는 글자 제거
function safeName(s) {
  return String(s || '').replace(/[^0-9A-Za-z_-]/g, '').slice(0, 40);
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

// ----- 4. 시험용 (편집기에서 직접 실행) -----
// 편집기 위쪽에서 testDoPost 를 고르고 [실행] → 권한 허용 → 시트와 '연구결과' 폴더가 생기는지 확인
function testDoPost() {
  const png1x1 =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  const sample = { response_id: 'TEST-0000', app_version: 'v2', student_name: '시험', q1_atom_micro_open_text: '시험 응답', q1_atom_micro_open_image: png1x1 };
  const res = doPost({ postData: { contents: JSON.stringify(sample) } });
  console.log(res.getContent());
}
