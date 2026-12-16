# プリのパーツ検出機能

## 処理の流れ

```mermaid
%%{init: {'theme': 'base', 'themeVariables': { 'edgeLabelBackground':'transparent'}}}%%
flowchart TB
    %% 上部：緑色のワーカーグループ群
    subgraph WorkersArea[" "]
        direction LR
        
        subgraph G_Bg["背景除去<br>(ワーカー)"]
            direction TB
            W_Bg1["ワーカー 1"]
        end

        subgraph G_Person["人物検出<br>(ワーカー)"]
            direction TB
            W_P1["ワーカー 1"]
            W_P2["ワーカー 2"]
        end

        subgraph G_Landmark["ランドマーク検出<br>(ワーカー)"]
            direction TB
            W_L1["ワーカー 1"]
            W_L2["ワーカー 2"]
        end

        subgraph G_Hair["前髪分離<br>(ワーカー)"]
            direction TB
            subgraph HairRow1[" "]
                direction LR
                W_H1["ワーカー 1"]
                W_H2["ワーカー 2"]
            end
            subgraph HairRow2[" "]
                direction LR
                W_H3["ワーカー 3"]
                W_H4["ワーカー 4"]
            end
            HairRow1 ~~~ HairRow2
        end
    end

    %% 中央：モデルマネージャー
    ModelManager["モデルマネージャー"]

    %% 下部：並列処理エリア
    subgraph Parallel["画像が並列で処理される"]
        direction LR
        Img["画像"] --> DetectMethod["<b>検出メソッド</b><br>・画像から人物とその顔の<br>　パーツを抽出"]
        DetectMethod --> DetectedFace["<b>検出結果の顔のクラス</b><br>・背景除去済みの画像<br>・顔の輪郭<br>・目の輪郭<br>・鼻の輪郭<br>・口の輪郭<br>・虹彩の縁<br>・..."]
        DetectedFace --> Img
    end

    %% 矢印の接続（画像と同じ双方向・単方向関係）
    G_Bg <--> ModelManager
    G_Person <--> ModelManager
    G_Landmark <--> ModelManager
    G_Hair <--> ModelManager

    ModelManager <--> DetectMethod
    ModelManager --> DetectedFace

    %% スタイル定義（画像の配色を再現）
    classDef greenBox fill:#54be6b,stroke:#2e7d32,stroke-width:2px,color:#000,font-weight:bold
    classDef yellowNode fill:#f4c430,stroke:#c49000,stroke-width:2px,color:#000,font-weight:bold
    classDef blueNode fill:#2b95eb,stroke:#1565c0,stroke-width:2px,color:#fff,font-weight:bold
    classDef purpleBox fill:#e5d1f2,stroke:#9c27b0,stroke-width:2px,color:#000
    classDef redNode fill:#e63919,stroke:#b71c1c,stroke-width:2px,color:#fff,font-weight:bold
    classDef whiteBox fill:#ffffff,stroke:#757575,stroke-width:2px,color:#000
    classDef invisible fill:transparent,stroke:none

    class G_Bg,G_Person,G_Landmark,G_Hair greenBox
    class W_Bg1,W_P1,W_P2,W_L1,W_L2,W_H1,W_H2,W_H3,W_H4 yellowNode
    class ModelManager blueNode
    class Parallel purpleBox
    class Img redNode
    class DetectMethod,DetectedFace whiteBox
    class WorkersArea,HairRow1,HairRow2 invisible

    %% 矢印の色設定（0〜5が黄色、6〜8が赤色）
    linkStyle 0,1,2,3,4,5 stroke:#eab308,stroke-width:2.5px
    linkStyle 6,7,8 stroke:#e63919,stroke-width:2.5px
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
