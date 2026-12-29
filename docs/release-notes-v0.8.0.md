# TimeMachineKit 0.8.0

core、element、nobita-adapter は 0.8.0 にそろえてください。Nobita 連携を使う場合は、`@nobita-editor/core` と `@nobita-editor/element` を両方とも 0.1.1 から 0.2.0 に更新します。[導入手順](distribution-guide.md)

- 通常と添付対応の投稿欄で、作成できるブロックを段落と箇条書きに絞りました。既存の保存形式と送信時の検証は維持しています。
- 日本語の文中で `ここは**太字**です` と入力すると「太字」に書式が付きます。貼り付けた場合は記号も本文として残ります。
- 標準のプレーンテキスト投稿欄に Nobita の追加は不要です。
