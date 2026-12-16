# プリの加工ロジック

## 処理の流れ

```mermaid
flowchart TB
    Input["<b>前処理済みデータ & 元画像</b><br>・検出パーツ (マスク / スプライン)<br>・パーソナルカラー判定値 (b*)"] --> Decomp["<b>光源・アルベド分離 (Intrinsic)</b><br>・元の色 (アルベド) と陰影の分解<br>・球面調和関数 (SH) による光源推定"]

    subgraph PerPerson["人物ごとの個別処理 (差分のみ再計算)"]
        direction TB
        Decomp --> Makeup["<b>アルベド加工・メイク適用 (GPGPU / Wasm)</b><br>・元色のリセット＆理想メイクへの差分寄せ<br>・独自美化処理 / カラコン透過テクスチャ合成<br>・b*値に基づく自然な色調補正"]
        Makeup --> MeshDeform["<b>3D化・非ユークリッド変形</b><br>・深度推定 (FaceDepth) による3Dモデル化<br>・顔マスク重み制約付き変形 (手・髪を回避)<br>・3D中心への輪郭補正 / Eライン形成"]
        MeshDeform --> Material["<b>マテリアル割り当て</b><br>・肌 / 髪 / 布 (マット) / 金属 (輝度判定Specular)<br>・リップ・アイシャドウのツヤ・ラメ情報付与"]
    end

    UI["<b>UIパラメータ変更</b><br>・人物選択 / スライダー・選択式<br>・初期値によるデフォルト適用"] -.->|変更人物の差分パラメータのみ送信| Makeup

    Material --> SceneMerge["<b>全人物3Dモデル結合・PBRレンダリング (Three.js)</b><br>・シーン使い回し＆モデル入れ替え<br>・推定光源＋スタジオライティング再現<br>・背景透過レンダリング (約2FPS)"]
    SceneMerge --> Output["加工済み画像出力"]

    style Input fill:#e63919,stroke:#a3240d,stroke-width:2px,color:#fff
    style Decomp fill:#ffffff,stroke:#737373,stroke-width:2px,color:#000
    style Makeup fill:#ffffff,stroke:#737373,stroke-width:2px,color:#000
    style MeshDeform fill:#ffffff,stroke:#737373,stroke-width:2px,color:#000
    style Material fill:#ffffff,stroke:#737373,stroke-width:2px,color:#000
    style UI fill:#e8d5f5,stroke:#9b59b6,stroke-width:2px,color:#000
    style SceneMerge fill:#2b95eb,stroke:#1b6cb0,stroke-width:2px,color:#fff
    style Output fill:#e63919,stroke:#a3240d,stroke-width:2px,color:#fff
```

---

## 決定記録

### 3Dレンダリングエンジンにおける素のThree.jsの採用

* **ステータス:** 承認済み (Accepted)

#### コンテキストと課題
プロカメラマン・スタジオ品質のライティング（PBR）およびWebGPU対応を実現しつつ、React等のUIフレームワークに依存しない純粋なロジックとして独立させる必要がある。Babylon.jsやReact Three Fiber (R3F) も候補に挙がった。

#### 決定事項
拡張性の高さと純粋なプログラムとしての独立性を重視し、R3Fではなく **素のThree.js** を採用する。なお、WebGPU・WebGLの双方に非対応の環境は動作不可であるため、ページアクセス直後（モデルダウンロード前）にダイアログを表示して利用を断る仕様とする。

---

### 顔領域マスクを変形制約条件とした非ユークリッド3D幾何学変形

* **ステータス:** 承認済み (Accepted)

#### コンテキストと課題
単純な2D画像変形では立体感が損なわれ、また顔の前に手や髪が重なっている場合に背景や手まで歪んでしまう問題がある。

#### 決定事項
前処理で得られた領域マスクから「顔のみのマスク」を合成し、その重み（変換係数）を変形制約条件とすることで、エッジの滑らかさとトポロジーを維持したまま手や髪を回避して変形を行う。変形は **FaceDepth** による3Dモデルに対し、非ユークリッド幾何学を用いて **3D空間上の顔の中心に向かって** 輪郭およびEラインを補正する。

---

### Intrinsic画像分解と球面調和関数（SH）による光源・アルベド分離

* **ステータス:** 承認済み (Accepted)

#### コンテキストと課題
元画像に焼き付いた元の陰影や肌色をそのまま加工すると、PBRライティング時に二重の影や不自然な発色が生じる。

#### 決定事項
**Colorful Diffuse Intrinsic Image Decomposition** を用いて元画像をアルベド（元の色）と陰影に分離する。加工はアルベドに対して行い（ユーザーの元色・質感を一度リセットした上で、実在コスメやプロメイクを再現した理想状態へ差分を寄せる）、分離された陰影情報から **Spherical Harmonics Lighting Inverse Rendering** で元の光源環境を推定してPBRレンダリングの光源設定に活用する。

---

### アルベド段階でのカラコン合成およびPythonによるテクスチャ事前生成

* **ステータス:** 承認済み (Accepted)

#### コンテキストと課題
3Dモデル化後に眼球のベースカーブ（BC）へ物理的にコンタクトレンズをフィットさせる処理は計算量・実装コストともに過大である。また、実行時に乱数で虹彩模様を生成すると処理負荷が高い。

#### 決定事項
カラコンは **アルベド加工の段階で2Dテクスチャとして合成** し、他のパーツと同様にマテリアル情報を付与する。テクスチャはPythonスクリプトで事前に生成した正方形の透過画像を用い、加工時は回転させて使い回すことで計算量を削減する。
