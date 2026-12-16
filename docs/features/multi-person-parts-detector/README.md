# プリのパーツ検出機能

## 処理の流れ

```mermaid
flowchart TB
    subgraph Parallel["画像が並列で処理される (Web Worker)"]
        direction LR
        Img["画像"] --> DetectMethod["<b>検出メソッド</b><br>・画像から人物とその顔のパーツを抽出"]
        DetectMethod --> DetectedFace["<b>検出結果の顔のクラス (DetectedFace)</b><br>・背景除去済みの画像<br>・顔の輪郭 / 目の輪郭 / 鼻の輪郭 / 口の輪郭<br>・虹彩・瞳孔 / 涙袋 / まつ毛 / 髪・首マスク<br>・パーソナルカラー判定値 (b*)"]
        DetectedFace -.->|次の画像へ| Img
    end

    ModelManager["<b>モデルマネージャー</b><br>キュー管理・モデル展開タイミング制御・Wasmヒープ管理"]

    subgraph Workers["ワーカープール"]
        direction LR
        W_Bg["<b>背景除去 (IS-Net)</b><br>ワーカー1"]
        W_Person["<b>人物検出 (YOLO v11n)</b><br>ワーカー1 / ワーカー2"]
        W_Landmark["<b>ランドマーク検出 (MediaPipe)</b><br>ワーカー1 / ワーカー2"]
        W_Hair["<b>領域分割・前髪分離 (Face Parsing / ViTMatte)</b><br>ワーカー1 〜 ワーカー4"]
    end

    DetectMethod <--> ModelManager
    ModelManager --> DetectedFace
    ModelManager <--> Workers

    style Img fill:#e63919,stroke:#a3240d,stroke-width:2px,color:#fff
    style DetectMethod fill:#ffffff,stroke:#737373,stroke-width:2px,color:#000
    style DetectedFace fill:#ffffff,stroke:#737373,stroke-width:2px,color:#000
    style ModelManager fill:#2b95eb,stroke:#1b6cb0,stroke-width:2px,color:#fff
    style Parallel fill:#e8d5f5,stroke:#9b59b6,stroke-width:2px,color:#000
```

### パイプライン詳細フロー

1. **人物検出 (YOLO v11n)**: 重複のないバウンディングボックス（bbox）を検出し、領域外を透過。最大bboxと比較して幅・高さの双方が閾値未満の遠景人物は除外（横臥位などの片方のみ小さいケースは保持）。
2. **背景除去 (IS-Net)**: 肩が触れ合うなどbbox同士が一部重複する場合は結合して単一画像として透過処理を行い、境界の破綻を防止。
3. **領域分割とパーツ検出（bbox単位で並列実行）**:
  * **領域分割**: Face Parsingで顔・髪・首・手を抽出し、ViTMatteで髪のアルファマスクを細分化。フチの色は最も近い不透明ピクセルのRGB値で上書きしてグリーンバック等の色被りを除去。
  * **顔パーツ検出**: MediaPipe Face Landmarksをベースに、周辺ピクセルの色勾配と数学的手法を用いて高精度なCentripetal Catmull-Romスプライン曲線およびマスクを生成。
  * **パーソナルカラー判定**: 肌・唇のマスクをCIE Lab色空間、虹彩をHSV色空間へ変換して解析し、自然な加工のための基準値（`b*`値）を算出。

---

## 決定記録

### 人物検出モデルにおけるYOLO v11nの採用

* **ステータス:** 承認済み (Accepted)

#### コンテキストと課題
ブラウザ環境（Web Worker）でリアルタイム性を損なわずに人物領域を特定する必要がある。

#### 決定事項
人物検出モデルには **YOLO v11n** を採用する。YOLO v12nは精度に大差がない一方で推論コストが高いため却下とした。

---

### 重複bbox結合による背景除去（IS-Net）の破綻防止

* **ステータス:** 承認済み (Accepted)

#### コンテキストと課題
元画像全体への直接透過はAIの見落としリスクがあり、逆に検出されたbboxごとに個別透過を行うと、人物同士が密着してbboxが重なる領域で境界判定が破綻する。

#### 決定事項
一部が重なり合うbbox同士は事前に結合して1つの領域として **IS-Net** で透過処理を行い、独立したbboxのみ単体で処理する。

---

### 輪郭および領域データの表現形式の使い分け

* **ステータス:** 承認済み (Accepted)

#### コンテキストと課題
後段の顔加工処理において、パーツの形状変形や色調補正を高速かつ自然に行うための最適なデータ構造が必要である。

#### 決定事項
パーツの特性に応じて以下のデータ構造を使い分ける。座標系はすべて各人物の **bbox内ローカル座標** とする。
* **アルファマスク:** 髪、まつ毛、虹彩の模様、その他部位（首・手など）
* **円（中心座標＋半径）:** 虹彩、瞳孔
* **Centripetal Catmull-Romスプライン曲線:** 顔の輪郭（おでこを除く）、目（インサイドライン・上下フレームライン）、鼻、口、涙袋、目尻の三角ゾーン、アイホール

---

### 前眼部（虹彩・瞳孔）検出における二重楕円フィッティングの採用

* **ステータス:** 承認済み (Accepted)

#### コンテキストと課題
顔の向きが正面でない場合、虹彩や瞳孔は正円ではなく楕円として投影される。既存のランドマークモデルでは精度が不足する。

#### 決定事項
カスタムビルドしたOpenCV.jsを用い、コントラスト強調後のインサイドライン内側領域に対して、`fitEllipseAMS` と `fitEllipseDirect` をそれぞれRANSAC付きで並列実行する。原則としてAMSの結果を採用し、破綻（無限大・極小・異常なアスペクト比・双曲線等）が発生した場合のみDirectの結果へフォールバックする。
