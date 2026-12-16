# プリの高画質画像保持マネージャー

## 処理の流れ

```mermaid
flowchart LR
    Dev["開発者（呼び出し元）"] -->|"1. 画像を追加・参照破棄"| Wrapper["<b>独自画像クラス（ラッパー）</b><br>・画像IDの隠蔽（カプセル化）<br>・GC検知時の自動削除予約"]
    Wrapper <-->|"2. 追加 / 取得 / 削除要求"| Manager["<b>画像保持マネージャー（Singleton）</b><br>・UUID発行とライフサイクル管理<br>・用途別の型変換（ImageBitmap等）"]
    Manager -->|"3. 画像データ転送"| Worker["<b>保存用 Web Worker</b><br>・OffscreenCanvas描画<br>・ロスレスWebP変換（品質 1.0）"]
    Worker <-->|"4. バイナリ読み書き・削除"| OPFS[("<b>OPFS</b><br>一時画像フォルダ")]
    Wrapper -.->|"GC回収時（FinalizationRegistry）"| Manager

    style Dev fill:#e63919,stroke:#a3240d,stroke-width:2px,color:#fff
    style Wrapper fill:#ffffff,stroke:#737373,stroke-width:2px,color:#000
    style Manager fill:#2b95eb,stroke:#1b6cb0,stroke-width:2px,color:#fff
    style Worker fill:#ffffff,stroke:#737373,stroke-width:2px,color:#000
    style OPFS fill:#e8d5f5,stroke:#9b59b6,stroke-width:2px,color:#000
```

---

## 決定記録

### メモリ不足（OOM）防止のためのOPFS退避およびWebPロスレス圧縮

* **ステータス:** 承認済み (Accepted)

#### コンテキストと課題
スマートフォンやiPad等のブラウザ環境において、スマホカメラや一眼レフ（Node.js経由のWebSocket受信）から取得した高画質画像を複数枚メモリ上に保持し続けると、OOM（Out of Memory）によるクラッシュが発生する。

#### 決定事項
画像の追加時に即座にWeb Workerへ処理を移譲し、OffscreenCanvasを用いて **品質 `1.0` のロスレスWebP** へ変換した上で **OPFS（Origin Private File System）** の一時フォルダへ書き出す。メインスレッド側では画像データの参照を破棄し、必要なタイミングでのみOPFSから都度読み出す構成とする。

---

### マネージャーを隠蔽するラッパークラスとGC連動の自動リソース解放

* **ステータス:** 承認済み (Accepted)

#### コンテキストと課題
OPFSへの退避とUUIDによるID管理をアプリケーション側の開発者が毎回意識すると、コードが煩雑になり削除漏れによるストレージ圧迫も起きやすい。

#### 決定事項
内部に画像ID（UUID）のみを保持し、あたかも画像実体を保持しているかのように振る舞う **独自画像ラッパークラス** を提供する。さらに `FinalizationRegistry` を組み合わせ、ラッパーインスタンスがガベージコレクション（GC）で回収された際にOPFS上の実体ファイルも自動的に削除されるようにする。
