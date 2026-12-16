/**
 * 2次元座標点（各人物のbbox内ローカル座標系）
 */
export interface Point2D {
  /** X座標 (px) */
  x: number;
  /** Y座標 (px) */
  y: number;
}

/**
 * バウンディングボックス（元画像座標系）
 */
export interface BoundingBox {
  /** 左上X座標 (px) */
  x: number;
  /** 左上Y座標 (px) */
  y: number;
  /** 幅 (px) */
  width: number;
  /** 高さ (px) */
  height: number;
}

/**
 * Centripetal Catmull-Rom スプライン曲線データ
 */
export interface CatmullRomSpline {
  /** 制御点配列（bbox内ローカル座標） */
  points: Point2D[];
  /** 閉曲線かどうか */
  closed: boolean;
  /** 検出に成功したか（falseの場合は数学的手法による推定生成データ） */
  isDetected: boolean;
}

/**
 * 領域分割アルファマスクデータ（bbox内ローカル座標系）
 */
export interface AlphaMask {
  /** マスクの幅 (px) */
  width: number;
  /** マスクの高さ (px) */
  height: number;
  /** 0〜255のアルファ値配列 */
  data: Uint8ClampedArray;
}

/**
 * 円・楕円パラメータ（虹彩・瞳孔用）
 */
export interface EyeCircle {
  /** 中心座標（bbox内ローカル座標） */
  center: Point2D;
  /** 長軸半径 (px) */
  radiusX: number;
  /** 短軸半径 (px) */
  radiusY: number;
  /** 傾き角度 (rad) */
  rotation: number;
}

/**
 * 片目に関する検出パーツ群
 */
export interface EyeParts {
  /** インサイドライン（白目境界ギリギリまで補正済み） */
  insideLine: CatmullRomSpline;
  /** 上フレームライン */
  upperFrameLine: CatmullRomSpline;
  /** 下フレームライン */
  lowerFrameLine: CatmullRomSpline;
  /** 虹彩の輪郭 */
  iris: EyeCircle;
  /** 瞳孔の輪郭 */
  pupil: EyeCircle;
  /** 虹彩の模様マスク（虹彩領域内のみ抽出） */
  irisPatternMask: AlphaMask;
  /** 涙袋（上辺は下フレームラインを流用、未検出時は推定生成） */
  tearBag: CatmullRomSpline;
  /** 目尻の三角ゾーン（任意検出） */
  outerCornerTriangle?: CatmullRomSpline;
  /** アイホール（メイク色勾配優先、片目閉眼時は開眼側から推定） */
  eyehole: CatmullRomSpline;
  /** まつ毛マスク（ViTMatteによる細分化結果） */
  eyelashMask: AlphaMask;
}

/**
 * Face Parsing等による全身・顔周辺パーツの領域マスク群
 */
export interface SegmentationMasks {
  /** 髪の毛（ViTMatte細分化およびフチ色RGB馴染ませ処理済み） */
  hair: AlphaMask;
  /** 首 */
  neck: AlphaMask;
  /** 手 */
  hand: AlphaMask;
  /** その他拡張用ラベルのマスクマップ */
  others: Record<string, AlphaMask>;
}

/**
 * 処理ステップの役割識別子
 * モデル名ではなく機能単位で指定する
 */
export type ProcessingStep =
  | 'person_crop'      // 人物検出・背景除去
  | 'hair_segmentation'// 髪・首・手の領域分割およびマット処理
  | 'face_parts'       // 顔ランドマーク・目・輪郭等の詳細パーツ検出
  | 'personal_color';  // パーソナルカラー(b*値)判定

/**
 * モデルの段階的展開スケジュール定義
 * キーは任意のフェーズ識別子、値はそのフェーズで同時にメモリ展開するステップ配列
 */
export type DeploymentSchedule = Record<string, ProcessingStep[]>;

/**
 * ワーカーマネージャー初期化・実行オプション
 */
export interface DetectorOptions {
  /** ロードおよび実行を許可するステップの限定リスト */
  enabledSteps?: ProcessingStep[];
  /** OOM対策用の段階的モデル展開スケジュール */
  deploymentSchedule?: DeploymentSchedule;
  /** ワーカープール方式を使用する場合のモデル別ワーカー数上限 */
  workerConcurrency?: Partial<Record<ProcessingStep, number>>;
  /** モバイル回線等の非Wi-Fi環境時にダウンロード許可を求めるコールバック */
  onRequestDownloadPermission?: (totalBytes: number) => Promise<boolean>;
  /** モデルダウンロード全体の進捗コールバック (0.0 〜 1.0) */
  onDownloadProgress?: (progress: number) => void;
}

/**
 * 検出された1人物分の顔および周辺パーツ情報を保持するクラス
 */
export declare class DetectedFace {
  /** 元画像における人物のバウンディングボックス */
  readonly bbox: BoundingBox;
  /** 背景除去（透過）およびフチ色補正済みの人物画像データ */
  readonly croppedImage: ImageData;
  /** おでこを含まない実際の顔の輪郭 */
  readonly faceContour: CatmullRomSpline;
  /** 右目の詳細パーツ */
  readonly rightEye: EyeParts;
  /** 左目の詳細パーツ */
  readonly leftEye: EyeParts;
  /** 鼻の輪郭 */
  readonly noseContour: CatmullRomSpline;
  /** 口（唇）の輪郭 */
  readonly mouthContour: CatmullRomSpline;
  /** 髪・首・手などの領域マスク */
  readonly masks: SegmentationMasks;
  /** パーソナルカラー判定結果（CIE Lab色空間のb*値） */
  readonly personalColorBStar: number;
}
