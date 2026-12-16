/**
 * 発行される画像識別子（UUID v4形式を想定）
 */
type ImageId = string;

/**
 * 格納可能な入力画像の型
 * スマホカメラからの入力、または一眼レフ（Node.js連携のWebSocket経由）からの入力を想定
 */
type SourceImageInput = Blob | File | ImageBitmap | HTMLImageElement | ImageData;

/**
 * 高画質画像の実体をOPFSへ退避し、メモリ消費（OOM）を防ぐシングルトンクラス。
 * クラス定義自体は非公開とし、シングルトンインスタンス（`puriHighResImageStoreManager`）経由でのみ利用させる。
 *
 * @remarks
 * - **実行環境**: 通常のWebアプリ、および一眼レフPTP制御・印刷用のNode.jsと連携するブース版Webアプリの双方で共通利用される。
 * - **ストレージ初期化**: インスタンス生成時（ページアクセス時）にOPFS内の一時画像フォルダの存在を確認し、残存していればフォルダごと削除してクリーンな状態にする。
 */
declare class puriHighResImageStoreManager {
  /**
   * 画像をストレージへ退避し、割り当てられた画像IDを返す。
   *
   * @remarks
   * **内部処理メモ**:
   * 1. 画像が渡されたら即座にWeb Workerへ処理を移譲する（メインスレッドのブロック防止）。
   * 2. Worker内で `OffscreenCanvas` を使用し、ロスレス設定（品質 `1.0`）でWebP形式へ変換する。
   * 3. 発行したUUIDをファイル名として、OPFSの一時画像フォルダ内に保存する。
   * 4. 保存完了後、呼び出し元へ画像IDを返す（呼び出し元はその後、元画像の参照を断ち切ること）。
   *
   * @param image 保存対象の高画質画像データ
   * @returns 割り当てられた一意の画像ID
   */
  add(image: SourceImageInput): Promise<ImageId>;

  /**
   * 指定された画像IDの画像を `ImageBitmap` としてOPFSから取得する。
   *
   * @remarks
   * **内部処理メモ**:
   * OPFSから取得した `File` (`Blob`) から、`OffscreenCanvas` 等を介さずに `createImageBitmap` で直行変換して返す。
   *
   * @param id 対象の画像ID
   * @returns デコード済みの ImageBitmap
   */
  getAsImageBitmap(id: ImageId): Promise<ImageBitmap>;

  /**
   * 指定された画像IDの画像を `HTMLImageElement` としてOPFSから取得する。
   *
   * @remarks
   * **内部処理メモ**:
   * OPFSから取得した `Blob` に対して `URL.createObjectURL` で一時URLを生成し、`img.src` に設定する。
   * メモリリークを防ぐため、`onload` イベント発火時に自動で `URL.revokeObjectURL` を実行して解放する。
   *
   * @param id 対象の画像ID
   * @returns 読み込み完了済みの HTMLImageElement
   */
  getAsHTMLImageElement(id: ImageId): Promise<HTMLImageElement>;

  /**
   * 指定された画像IDの画像を変換せず `File`（または `Blob`）のままOPFSから取得する。
   *
   * @remarks
   * **内部処理メモ**:
   * 変換処理を一切挟まず、OPFS上のファイルハンドルから直接取得したバイナリをそのまま返す。
   *
   * @param id 対象の画像ID
   * @returns OPFS上のWebPファイル実体
   */
  getAsFile(id: ImageId): Promise<File>;

  /**
   * 指定された画像IDに対応する画像ファイルのみをOPFSから個別に削除する。
   *
   * @param id 削除対象の画像ID
   */
  remove(id: ImageId): Promise<void>;

  /**
   * OPFS内の一時画像フォルダの存在を確認し、存在すればフォルダごとすべて削除する。
   * 撮影セッション終了時やリセット時の明示的なクリーンアップに使用する。
   */
  clear(): Promise<void>;
}

/**
 * `PuriHighResImageStoreManager` の存在を隠蔽し、開発者が通常の画像オブジェクトのように扱えるようにするラッパークラス。
 *
 * @remarks
 * **設計・実装メモ**:
 * - **カプセル化**: 内部では画像データ本体ではなく `#imageId` のみを保持し、ユーザー（開発者）にインスタンス内に画像が入っているかのように錯覚させる。
 * - **非同期初期化**: JavaScriptの仕様上 `constructor` で `await` できないため、インスタンス生成後に専用の `init` メソッドを呼ぶか、静的ファクトリメソッド経由で初期化する設計とする。
 * - **自動ガベージコレクション連動**: `FinalizationRegistry` に自身を登録しておき、このインスタンスへの参照が切れてGC対象になった際、裏側で自動的に `PuriHighResImageStoreManager.remove(id)` と同等の削除処理を実行してOPFSの容量を解放する。
 */
export declare class ManagedHighResImage {
  /**
   * 内部で管理しているOPFS上の画像ID（外部からは完全に隠蔽）
   */
  #imageId: ImageId;

  /**
   * 非同期初期化メソッド。
   * 裏側で `puriHighResImageStoreManager.add(image)` を実行し、返却された画像IDを `#imageId` に保持する。
   *
   * @param image 保持したい高画質画像データ
   */
  init(image: SourceImageInput): Promise<void>;

  /**
   * 保持している画像を `ImageBitmap` として取り出す。
   * 裏側で `puriHighResImageStoreManager.getAsImageBitmap(this.#imageId)` を呼び出す。
   */
  toImageBitmap(): Promise<ImageBitmap>;

  /**
   * 保持している画像を `HTMLImageElement` として取り出す。
   * 裏側で `puriHighResImageStoreManager.getAsHTMLImageElement(this.#imageId)` を呼び出す。
   */
  toHTMLImageElement(): Promise<HTMLImageElement>;

  /**
   * 保持している画像を変換なしの `File` として取り出す。
   * 裏側で `puriHighResImageStoreManager.getAsFile(this.#imageId)` を呼び出す。
   */
  toFile(): Promise<File>;

  /**
   * 明示的にOPFS上の画像実体を削除する。
   * 裏側で `puriHighResImageStoreManager.remove(this.#imageId)` を呼び出す。
   *
   * @remarks
   * `FinalizationRegistry` による自動解放が機能するため、実務上で明示的に呼ばれる機会は少ない想定だが、即時解放したい場合のために用意する。
   */
  remove(): Promise<void>;
}

/**
 * 外部から利用する画像保持マネージャーのシングルトンインスタンス
 */
export declare const puriHighResImageStoreManager: PuriHighResImageStoreManager;
