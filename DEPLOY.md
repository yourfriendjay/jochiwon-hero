# 어벤져스: 둠스데이 4:4 난투극 웹 배포 가이드

이 프로젝트는 Node.js + Socket.IO 기반 실시간 멀티플레이어 웹게임입니다. 아래 두 가지 방법 중 하나로 바로 웹에 띄워 카카오톡/디스코드로 친구들에게 링크를 공유할 수 있습니다.

---

## 방법 1. Render.com에 무료로 영구 웹게임 띄우기 (추천)

`render.yaml` 설정 파일이 이미 준비되어 있습니다.

1. 이 프로젝트 폴더를 GitHub 저장소(Repository)에 업로드(Push)합니다.
2. [Render.com](https://render.com)에 GitHub 계정으로 로그인합니다.
3. **New +** → **Blueprint**를 클릭하고 GitHub 저장소를 선택합니다.
4. `render.yaml`이 자동 인식되면 **Apply**를 누릅니다.
5. 약 1~2분 뒤 발급되는 `https://jochiwon-hero.onrender.com` 주소로 전 세계 어디서나 바로 접속할 수 있습니다!

---

## 방법 2. 지금 내 PC에서 10초 만에 임시 웹 주소 띄우기

서버가 실행 중(`npm start`, 포트 `3000`)인 상태에서 새 터미널을 열고 아래 명령 중 하나를 실행하면 즉시 `https://...` 공유 링크가 생성됩니다.

### Cloudflare Tunnel (가장 빠르고 안정적)
```bash
npx cloudflared tunnel --url http://localhost:3000
```

### Localtunnel (설치 없이 바로 실행)
```bash
npx localtunnel --port 3000
```

생성된 `https://...` 주소를 카카오톡이나 디스코드에 공유하면 친구들이 바로 들어와 **사용자 아이디 + 4자리 비밀번호**만 입력해 4:4 난투극을 함께 즐길 수 있습니다!
