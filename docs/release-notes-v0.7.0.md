# TimeMachineKit 0.7.0

core、element、nobita-adapter のバージョンを 0.7.0 にそろえてください。[導入手順](distribution-guide.md)

- 標準投稿欄は、一覧の開示版が更新されたときに、同じ閲覧者・対象で投稿権限を再確認できた宛先の未送信下書きを復元します。送信中の本文や、再取得失敗時の下書きは破棄します。
- Nobita の投稿欄では題名を隠し、余白を縮小しました。辞書と本文の読み上げ名を指定できます。待機時の既定表示は空です。

## アダプターの移行

- submit と lookup の戻り値を core の `SubmissionStatus` に合わせてください。committed には receipt、rejected には code と message が必要です。[返却例](../adapters/nobita/README.md)
- 状態を網羅的に処理する場合は `CONTRACT_INVALID` を追加してください。応答が不正な場合は照会のみ可能です。
- ACCESS_DENIED、SESSION_EXPIRED、VIEW_CHANGED でも投稿欄を閉じます。再表示前に権限を再取得してください。
