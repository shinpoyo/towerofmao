# AGENTS.md（転生スライムの逆襲）

## このリポジトリ
- 転生を繰り返して塔を登るドット絵の放置RPG（ブラウザゲーム）
- 公開先は https://shinpoyo.com/towerofmao/ 、紹介ページは https://shinpoyo.com/works/towerofmao/
- ゲームの id は `towerofmao`、セーブキーは `mao.tower.progress.v1`（既存セーブ保護のため変更しない）
- `main` に入ると `.github/workflows/deliver.yml` が型チェックとテスト → 書き出し → `shinpoyo/shinpoyo.github.io` の `towerofmao/` へ自動配達する（鍵：`SITE_DEPLOY_KEY`／サイト側 Deploy key `towerofmao-delivery`）

## コマンド
- `npm run dev`：ローカル起動
- `npm run typecheck`：TypeScript 型チェック（`tsc --noEmit`）
- `npm test`：単体テスト（Node 22+、`--experimental-strip-types`）
- `npm run build`：単一HTML `index.html` を書き出し
- `npm run build:site`：サイト配達用 `dist/index.html` を書き出し
- `npm run qa`：Playwright E2E・20画面サイズ検査（`--webkit` / `--firefox` / `--all`）
- `npm run journey` / `npm run journey:long`：登頂シミュレーション

## 設計・表記の決まり
- スマホ縦画面優先で塔が画面の主役。PC・横画面でも崩れないこと
- プレイヤー向け画面に総数（例：`6/31` や「全8体」）を出さず、未発見はシルエットで隠す
- 不足ボタンはグレー表示＋必要コストのみ（残り個数は書かない）
- 報告・コミット・PR・作業履歴（`docs/worklog/YYYY-MM-DD-内容.md`）はやさしい日本語で書く
- `main` への反映は「公開して」など明示的な指示があってから行う
- 名前や遊び方を変えたら `shinpoyo/shinpoyo.github.io` の `_data/site.json` と `_src/` も合わせて更新する
