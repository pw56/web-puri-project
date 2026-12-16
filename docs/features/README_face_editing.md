# 顔加工機能

## 処理の流れ

```mermaid
flowchart LR
    User["UIパラメータ変更"] --> EditFace["<b>EditFaceクラス</b><br>・目の加工<br>・鼻の加工<br>・口の加工<br>・涙袋の加工<br>・透明肌補正<br>・美肌補正<br>・輪郭補正など"]
    EditFace --> Render["処理結果を反映"]

    style User fill:#e63919,stroke:#a3240d,stroke-width:2px,color:#fff
    style EditFace fill:#ffffff,stroke:#737373,stroke-width:2px,color:#000
    style Render fill:#2b95eb,stroke:#1b6cb0,stroke-width:2px,color:#fff
```

---

## 決定記録

### 複数パーツ加工の合成時における描画順序の決定基準

* **ステータス:** 承認済み (Accepted)

#### コンテキストと課題
顔の複数パーツに対する加工結果を合成する際、各パーツの加工領域の一部が重なり合う場合があり、不自然な描画にならないよう適切な重ね順を決定する必要がある。

#### 決定事項
加工後の結果の一部が重なる場合、顔ランドマークの奥行き（Z軸情報）を基準として重ねる順番を判断し、手前に位置するパーツが上に描画されるように合成する。
