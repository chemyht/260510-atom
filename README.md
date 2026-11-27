# Atom & Ion Representation Research App

학생의 원자 및 이온 개념 표상을 그림과 글로 수집하기 위한
웹 기반 연구 도구입니다.

## Overview

본 웹앱은 학생이 제시된 과학 개념을
그림과 텍스트로 표현할 수 있도록 설계되었습니다.

### Tasks (v2, 본 문항 8개)

1. 원자 하나의 모습 (문항 1)
2. 헬륨·물 입자의 미시 표상(2-가), 화학식(2-나), 물 분해 결과와 물 입자의 구성(2-다)
3. 리튬 원자가 이온이 될 때의 변화(3-가), 원소 기호·이온 기호(3-나)
4. 전류를 흘린 거름종이의 색 이동(4-가)과 이온의 이동(4-나)

기본정보(이름·학교명·학교급·학년·반·번호·성별)와 사전 질문 2개를 먼저 받습니다. 이름 등 식별정보는 동의 확인과 참여자코드 부여에만 쓰고 분석 자료에서는 지웁니다.

## Architecture

GitHub Pages
    ↓
Google Apps Script
    ├── Google Sheets
    └── Google Drive

## Project Structure

```
/
├── index.html          화면 뼈대
├── css/style.css       디자인
├── js/config.js        서버 주소·파일 위치 설정
├── js/app.js           앱 동작
├── data/data.csv       기본정보·사전 질문·본 문항 (문항 수정은 여기서)
├── apps-script/Code.gs 응답 저장 서버(Google Apps Script) 사본
├── images/             문항 그림
├── AGENTS.md           AI 작업 규칙
└── README.md
```

로컬에서 확인할 때는 index.html을 더블클릭하지 말고 로컬 서버(예: Cursor/VS Code의 Live Server)로 여세요.
문항 CSV를 읽어 오려면 서버로 열어야 합니다.

## Data Flow

1. 기본정보 입력 (응답 코드 자동 부여)
2. 문항별 그림 및 텍스트 작성
3. 응답 데이터 생성
4. Google Apps Script로 전송
5. 텍스트/메타데이터 → Google Sheets (`responses_v2` 시트)
6. 그림 → Google Drive (`연구결과/q1 응답`~`q4 응답` 폴더)

## Development

### Local

...

### Test deployment

GitHub Pages ...

## Environments

- Development
- Test
- Production

## Data & Privacy

연구 데이터 및 개인정보는 GitHub 저장소에 저장하지 않습니다.
GitHub Pages는 사용자 인터페이스 제공에만 사용합니다.

## Version

Research pilot: v0.x
Main study: v1.0.0

## License / Research Notice

Research use only.
