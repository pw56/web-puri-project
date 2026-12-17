import {
  DetectedFace,
  DetectorOptions,
  ProcessingStep,
} from './types';

/**
 * プリ撮影画像のパーツ検出およびWeb Worker・Wasmメモリを統括するマネージャークラス
 * プリ以外でも使える(ECサイトのAR機能など)
 */
export declare class BeautyGradeMultiPersonPartsDetectorManager {
  constructor(options?: DetectorOptions);

  /**
   * 必要なAIモデルをOPFSキャッシュまたはネットワークから準備する。
   * ページアクセス時（撮影前）の事前呼び出しを推奨。
   *
   * @param targetSteps 事前に読み込むステップを限定する場合に指定
   */
  preloadModels(targetSteps?: ProcessingStep[]): Promise<void>;

  /**
   * 展開スケジュール（deploymentSchedule）の指定キーに対応するフェーズへモデル展開を進める。
   * 前フェーズで使用していたモデルは破棄され、Wasmヒープメモリがリセットされる。
   *
   * @param scheduleKey 展開スケジュール辞書のキー
   */
  advanceDeploymentByKey(scheduleKey: string): Promise<void>;

  /**
   * 展開スケジュール（deploymentSchedule）の要素順に従って次のフェーズへモデル展開を進める。
   * 前フェーズのモデル破棄とWasmヒープリセットを自動的に行う。
   *
   * @returns 次のフェーズへ進めた場合はtrue、全フェーズ完了済みの場合はfalse
   */
  advanceDeploymentNext(): Promise<boolean>;

  /**
   * 1枚の画像から人物を検出し、各人物ごとの顔パーツ解析結果を並列ワーカー経由で抽出する。
   * 撮影直後に呼び出すことで、次画像の撮影と並行してバックグラウンド処理を実行できる。
   *
   * @param image 入力画像（ImageBitmap, HTMLImageElement, ImageData等）
   * @param steps 今回実行する処理を特定のステップのみに限定する場合に指定
   * @returns 検出された人数分の DetectedFace インスタンス配列
   */
  detect(
    image: ImageBitmap | HTMLImageElement | ImageData,
    steps?: ProcessingStep[]
  ): Promise<DetectedFace[]>;

  /**
   * すべてのWeb Workerを終了し、OPFS以外のメモリおよびWasmヒープを完全に解放する。
   */
  dispose(): Promise<void>;
}
