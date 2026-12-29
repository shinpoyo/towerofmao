# shinpoyo.com への自動配達と掲載を設定する

## 依頼

「Shinpoyo.comにも公開するよね？公開する手順がスキル化されているはずだよね」

そのあと、add-game 標準方式で公開まで一気に進める方針を確認した。

## やったこと

- サイト自動配達用の設定ファイル `game.json` と `.github/workflows/deliver.yml` を追加した
- 配達用の単一 HTML を `dist/index.html` に書き出す `scripts/pack-site.mjs` と `npm run build:site` を追加した（`dist/` を `.gitignore` に追加）
- リポジトリのルールとコマンドをまとめた `AGENTS.md` を追加した

## 確かめたこと

- `shinpoyo.github.io/_tools/deliver_game.py` に `--test --no-place` を付けて実行し、`npm ci`・単体テスト 84 件・書き出し・表示名の一致チェックが警告なしで通った
- GitHub Actions の `Deliver to site` ワークフローが Node 22 環境で通ることを確認した

## できなかったこと・残り

- 実機のスマホでの手ざわりと音の確認は未実施
