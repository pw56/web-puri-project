# 落書き機能

## 処理の流れ

```mermaid
flowchart LR
    User["ユーザーの入力"] --> Drawing["<b>PuriDrawingクラス</b><br>・ペンの落書き<br>・スタンプの描画<br>・落書きレイヤー全般の保持"]
    Drawing --> Render["描画"]

    style User fill:#e63919,stroke:#a3240d,stroke-width:2px,color:#fff
    style Drawing fill:#ffffff,stroke:#737373,stroke-width:2px,color:#000
    style Render fill:#2b95eb,stroke:#1b6cb0,stroke-width:2px,color:#fff
```

---

## 決定記録

### ブラウザレンダリングを最大限活用するためのレイヤー構成の採用

* **ステータス:** 承認済み (Accepted)

#### コンテキストと課題
画像編集画面において、パフォーマンスを維持しつつ、背景・被写体・落書きの各要素を独立して効率的に扱う必要がある。

#### 決定事項
可能な限りブラウザのネイティブレンダリング機能を活用するため、各レイヤーを以下のHTML要素で実装する。
* **背景レイヤー:** `img` 要素
* **被写体レイヤー:** `img` 要素
* **落書きレイヤー:** `canvas` 要素

---

### アスペクト比が異なる背景画像の切り抜き仕様

* **ステータス:** 承認済み (Accepted)

#### コンテキストと課題
アップロードモードと撮影モードでは、元の画像の縦横比（アスペクト比）が異なる場合がある。

#### 決定事項
CSSの `object-fit: cover` と同様に、背景画像の元の縦横比を保ったまま、使用される画像（キャンバス）のサイズに合わせて中央部分を切り取って表示する。
