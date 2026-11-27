// =====================================================
// 앱 설정 파일
// 서버 주소나 파일 위치가 바뀌면 이 파일만 고치면 됩니다.
// =====================================================

window.APP_CONFIG = Object.freeze({
  // Google Apps Script 웹앱 주소 (Apps Script에서 '배포'할 때 받은 주소)
  // 이 주소는 학생 브라우저에도 보이는 공개 주소라서 비밀 값이 아닙니다.
  // Apps Script를 새로 배포해 주소가 바뀌면 여기만 바꾸세요.
  SCRIPT_URL:
    'https://script.google.com/macros/s/AKfycbwwJxZkOH-befqbeiGo6wD4U1HNlcGOK-9vb16Eo-F76D0EyFX1op6G087XgkTCOPsDKQ/exec',

  // 문항 목록 파일 (기본정보·사전 질문·본 문항)
  QUESTIONS_CSV: 'data/data.csv',

  // 문항 그림이 들어 있는 폴더
  IMAGE_DIR: 'images/',

  // 그림판 저장 크기 (가로×세로, 16:9). 문항 그림(응답 틀)과 같은 크기로 맞춤.
  // 모든 학생의 그림이 이 크기로 저장되어 AI 분석 조건이 같아집니다.
  CANVAS_WIDTH: 1280,
  CANVAS_HEIGHT: 720,
});
