# TimeMachineKit 0.8.1

他の人のコメント削除などで `accessVersion` が変わったとき、Nobita の書式付き投稿欄で編集中の本文と書式を保持できるようになりました（[#42](https://github.com/TommyKammy/TimeMachineKit/issues/42)）。

- ホストは `mountManagedNobitaComposer` に `viewerKey` を指定し、同じ閲覧者・対象・宛先への投稿権限を再確認した結果を `updateAccessVersion` の第2引数に渡してください。[設定例](../adapters/nobita/README.md#managed-composer-access-refresh)
- 版だけを渡す既存の呼び出しでは、版変更時に従来どおり下書きを破棄します。権限を確認できない場合や送信結果が未確定の場合も保持しません。添付対応の投稿欄は版変更時に破棄します。
- core、element、nobita-adapter は 0.8.1 にそろえてください。Nobita の依存バージョンは 0.2.0 のままです。[導入手順](distribution-guide.md)

## npm からの導入

```sh
npm install --save-exact @timemachinekit/core@0.8.1 @timemachinekit/element@0.8.1
# Nobita 連携を使う場合
npm install --save-exact @timemachinekit/nobita-adapter@0.8.1 @nobita-editor/core@0.2.0 @nobita-editor/element@0.2.0
```
