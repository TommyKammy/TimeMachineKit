# TimeMachineKit v0.6.0 リリースノート

TimelineKit は v0.6.0 から **TimeMachineKit** に名称を変更しました。npm にある別製品 `@timelinekit/core` との混同を防ぐため、3つのパッケージを新しいスコープに統一しました。[変更内容 #32](https://github.com/TommyKammy/TimeMachineKit/pull/32)

## npm からインストール

[@timemachinekit/core](https://www.npmjs.com/package/@timemachinekit/core)、[@timemachinekit/element](https://www.npmjs.com/package/@timemachinekit/element)、[@timemachinekit/nobita-adapter](https://www.npmjs.com/package/@timemachinekit/nobita-adapter) を MIT ライセンスで公開しました。

```sh
npm install --save-exact @timemachinekit/core@0.6.0 @timemachinekit/element@0.6.0
```

標準 UI はこの2パッケージで動作します。ヘッドレス構成は core だけで利用できます。

リッチ編集を使う場合のみ、Nobita のコミット `d8ea07e97ce31a320ef426c399196e0fe53af403` から作成した2つの tarball を `vendor/` に置き、以下を追加で実行してください。Nobita 本体は npm 未公開です。

```sh
npm install --save-exact @timemachinekit/nobita-adapter@0.6.0 ./vendor/nobita-core-0.1.0.tgz ./vendor/nobita-element-0.1.0.tgz
```

## v0.5.1 からの移行

**依存定義と import の変更が必要です。** サブパス、公開 API、`<timeline-kit>`、CSS 変数、イベント、保存データ形式は同じです。データ移行は不要です。

| 旧名 | 新名 | 配布ファイル |
| --- | --- | --- |
| `@timelinekit/core` | `@timemachinekit/core` | `timemachinekit-core-0.6.0.tgz` |
| `@timelinekit/element` | `@timemachinekit/element` | `timemachinekit-element-0.6.0.tgz` |
| `@timelinekit/nobita-adapter` | `@timemachinekit/nobita-adapter` | `timemachinekit-nobita-adapter-0.6.0.tgz`（任意） |

npm に移行する場合は、旧名の依存と旧 core のローカル override を削除してから上のコマンドを実行します。import の `@timelinekit/` を `@timemachinekit/` に置き換え、ロックファイルを更新してください。npm の `@timelinekit/core` は別製品です。

## ローカル配布物を使う場合

[GitHub Releases](https://github.com/TommyKammy/TimeMachineKit/releases/tag/v0.6.0) の Assets から上記3ファイルと `SHA256SUMS` を取得し、同じディレクトリで `shasum -a 256 -c SHA256SUMS` を実行します。必要なファイルを利用側の `vendor/` に置き、pnpm では依存定義と `pnpm.overrides` の `@timemachinekit/core` に同じ `file:./vendor/timemachinekit-core-0.6.0.tgz` を指定します。この固定は npm 版では不要です。

## 検証

- npm 版は空のプロジェクトで標準構成を導入し、Nobita のローカル配布物を使ったアダプターの追加と、3パッケージの import を確認しました。
- [マージ後の CI](https://github.com/TommyKammy/TimeMachineKit/actions/runs/52255258107) で Node.js 22・24・26、Chromium・Firefox・WebKit、Nobita 連携を検証しました。
- 公式 Node.js 26.13.0 と pnpm 10.34.9 でクリーンビルドし、空のプロジェクトで3パッケージのオフライン導入と読み込みを確認しました。
- [バンドル計測](https://github.com/TommyKammy/TimeMachineKit/blob/v0.6.0/docs/measurements/bundle.md) の gzip サイズは全3構成で v0.5.1 と同じです。

[移行と切り戻し](migrations/v0.6.0.md) · [配布ガイド](distribution-guide.md)
